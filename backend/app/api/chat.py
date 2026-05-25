import json
import uuid

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select

from app.database import get_db, async_session
from app.middleware.auth_middleware import get_current_user
from app.models.user import User
from app.models.conversation import Conversation, Message
from app.schemas.chat import (
    CreateConversationRequest,
    UpdateConversationRequest,
    ChatStreamRequest,
    ConversationResponse,
    ConversationDetailResponse,
    MessageResponse,
)
from app.services.agent_service import agent_service

router = APIRouter(tags=["chat"])


@router.post("/conversations", response_model=ConversationResponse)
async def create_conversation(
    body: CreateConversationRequest,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    thread_id = str(uuid.uuid4())
    conv = Conversation(
        user_id=current_user.id,
        title=body.title,
        thread_id=thread_id,
    )
    db.add(conv)
    await db.flush()
    await db.refresh(conv)
    return ConversationResponse(
        id=conv.id,
        title=conv.title,
        thread_id=conv.thread_id,
        created_at=str(conv.created_at),
        updated_at=str(conv.updated_at),
    )


@router.get("/conversations", response_model=list[ConversationResponse])
async def list_conversations(
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(Conversation)
        .where(Conversation.user_id == current_user.id)
        .order_by(Conversation.updated_at.desc())
    )
    convs = result.scalars().all()
    return [
        ConversationResponse(
            id=c.id,
            title=c.title,
            thread_id=c.thread_id,
            created_at=str(c.created_at),
            updated_at=str(c.updated_at),
        )
        for c in convs
    ]


@router.get("/conversations/{conv_id}", response_model=ConversationDetailResponse)
async def get_conversation(
    conv_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(Conversation).where(
            Conversation.id == conv_id,
            Conversation.user_id == current_user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="对话不存在")

    msgs = [m for m in conv.messages] if conv.messages else []
    return ConversationDetailResponse(
        id=conv.id,
        title=conv.title,
        thread_id=conv.thread_id,
        created_at=str(conv.created_at),
        updated_at=str(conv.updated_at),
        messages=[
            MessageResponse(
                id=m.id,
                conversation_id=m.conversation_id,
                role=m.role,
                content=m.content,
                images=m.images,
                tool_calls=m.tool_calls,
                created_at=str(m.created_at),
            )
            for m in msgs
        ],
    )


@router.patch("/conversations/{conv_id}", response_model=ConversationResponse)
async def update_conversation(
    conv_id: int,
    body: UpdateConversationRequest,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(Conversation).where(
            Conversation.id == conv_id,
            Conversation.user_id == current_user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="对话不存在")

    conv.title = body.title
    await db.flush()
    await db.refresh(conv)
    return ConversationResponse(
        id=conv.id,
        title=conv.title,
        thread_id=conv.thread_id,
        created_at=str(conv.created_at),
        updated_at=str(conv.updated_at),
    )


@router.delete("/conversations/{conv_id}")
async def delete_conversation(
    conv_id: int,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(Conversation).where(
            Conversation.id == conv_id,
            Conversation.user_id == current_user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="对话不存在")

    await db.delete(conv)
    return {"message": "对话已删除"}


@router.post("/chat/stream")
async def chat_stream(
    body: ChatStreamRequest,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(Conversation).where(
            Conversation.id == body.conversation_id,
            Conversation.user_id == current_user.id,
        )
    )
    conv = result.scalar_one_or_none()
    if not conv:
        raise HTTPException(status_code=404, detail="对话不存在")

    user_msg = Message(
        conversation_id=conv.id,
        role="user",
        content=body.message,
        images=json.dumps(body.images, ensure_ascii=False) if body.images else "[]",
    )
    db.add(user_msg)
    await db.flush()

    conv_thread_id = conv.thread_id
    conv_id = conv.id
    user_message = body.message
    user_images = body.images

    try:
        await db.commit()
    except Exception:
        await db.rollback()
        raise

    async def event_generator():
        ai_content = ""
        ai_tool_calls = "[]"

        async for event in agent_service.stream_chat(
            thread_id=conv_thread_id,
            message=user_message,
            images=user_images,
            model=body.model,
            web_search_enabled=body.web_search_enabled,
            kb=body.kb,
        ):
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"

            if event["type"] == "done":
                ai_content = event.get("content", "")
                ai_tool_calls = event.get("tool_calls", "[]")

        async with async_session() as save_session:
            try:
                ai_msg = Message(
                    conversation_id=conv_id,
                    role="assistant",
                    content=ai_content,
                    tool_calls=ai_tool_calls,
                )
                save_session.add(ai_msg)
                await save_session.commit()
            except Exception:
                await save_session.rollback()

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
