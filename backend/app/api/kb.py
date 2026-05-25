import os
import uuid

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from sqlalchemy import select

from app.database import get_db
from app.middleware.auth_middleware import get_current_user
from app.models.user import User
from app.models.knowledge_base import KnowledgeBase, KnowledgeBaseFile
from app.schemas.kb import (
    CreateKbRequest,
    KbResponse,
    KbDetailResponse,
    KbFileResponse,
    KbSearchRequest,
)
from app.kb.retriever import search_kb, process_document, ensure_upload_dir
from app.core.config import settings

router = APIRouter(prefix="/kb", tags=["knowledge_base"])


@router.post("", response_model=KbResponse)
async def create_kb(
    name: str = Form(...),
    collection_name: str = Form(...),
    description: str = Form(""),
    files: list[UploadFile] = File(None),
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    existing = await db.execute(
        select(KnowledgeBase).where(KnowledgeBase.collection_name == collection_name)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="collection_name 已存在")

    ensure_upload_dir()

    import logging
    logger = logging.getLogger(__name__)
    logger.info(f"Creating KB: name={name}, collection={collection_name}, files={files}")

    kb = KnowledgeBase(
        user_id=current_user.id,
        name=name,
        collection_name=collection_name,
        description=description,
        file_count=0,
    )
    db.add(kb)
    await db.flush()

    saved_count = 0
    if files:
        logger.info(f"Processing {len(files)} file(s)")
        for file in files:
            if not file.filename:
                continue
            ext = os.path.splitext(file.filename)[1].lower()
            if ext not in (".pdf", ".docx", ".doc", ".txt", ".md", ".markdown"):
                continue

            unique_name = f"{uuid.uuid4()}{ext}"
            file_path = os.path.join(settings.UPLOAD_DIR, unique_name)

            content = await file.read()
            with open(file_path, "wb") as f:
                f.write(content)

            kb_file = KnowledgeBaseFile(
                kb_id=kb.id,
                filename=file.filename,
                file_path=file_path,
                file_size=len(content),
            )
            db.add(kb_file)

            await process_document(file_path, collection_name)

            saved_count += 1
    else:
        logger.info("No files uploaded")

    kb.file_count = saved_count
    await db.flush()
    await db.refresh(kb)

    return KbResponse(
        id=kb.id,
        name=kb.name,
        collection_name=kb.collection_name,
        description=kb.description or "",
        file_count=kb.file_count,
        created_at=str(kb.created_at),
        updated_at=str(kb.updated_at),
    )


@router.get("", response_model=list[KbResponse])
async def list_kb(
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(KnowledgeBase)
        .where(KnowledgeBase.user_id == current_user.id)
        .order_by(KnowledgeBase.updated_at.desc())
    )
    kbs = result.scalars().all()
    return [
        KbResponse(
            id=k.id,
            name=k.name,
            collection_name=k.collection_name,
            description=k.description or "",
            file_count=k.file_count,
            files=[
                KbFileResponse(
                    id=f.id,
                    filename=f.filename,
                    file_size=f.file_size,
                    created_at=str(f.created_at),
                )
                for f in (k.files or [])
            ],
            created_at=str(k.created_at),
            updated_at=str(k.updated_at),
        )
        for k in kbs
    ]


@router.get("/{kb_id}", response_model=KbDetailResponse)
async def get_kb(
    kb_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(KnowledgeBase).where(
            KnowledgeBase.id == kb_id,
            KnowledgeBase.user_id == current_user.id,
        )
    )
    kb = result.scalar_one_or_none()
    if not kb:
        raise HTTPException(status_code=404, detail="知识库不存在")

    files = [
        KbFileResponse(
            id=f.id,
            filename=f.filename,
            file_size=f.file_size,
            created_at=str(f.created_at),
        )
        for f in (kb.files or [])
    ]

    return KbDetailResponse(
        id=kb.id,
        name=kb.name,
        collection_name=kb.collection_name,
        description=kb.description or "",
        file_count=kb.file_count,
        created_at=str(kb.created_at),
        updated_at=str(kb.updated_at),
        files=files,
    )


@router.delete("/{kb_id}")
async def delete_kb(
    kb_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(KnowledgeBase).where(
            KnowledgeBase.id == kb_id,
            KnowledgeBase.user_id == current_user.id,
        )
    )
    kb = result.scalar_one_or_none()
    if not kb:
        raise HTTPException(status_code=404, detail="知识库不存在")

    for f in kb.files or []:
        if os.path.exists(f.file_path):
            os.remove(f.file_path)

    await db.delete(kb)
    return {"message": "知识库已删除"}


@router.post("/search")
async def search_knowledge_base(
    body: KbSearchRequest,
    current_user: User = Depends(get_current_user),
):
    results = search_kb(body.query, body.collection_name, body.top_k)
    return {"results": results}
