import os
import math
import json
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, Request, HTTPException
from fastapi.responses import HTMLResponse, RedirectResponse, JSONResponse
from sqlalchemy.orm import Session
from sqlalchemy import func, desc

from .database import get_db
from .models import User, Conversation, Message, KnowledgeBase, KnowledgeBaseFile, VerificationCode

templates_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), "templates")
from jinja2 import Environment, FileSystemLoader

jinja_env = Environment(loader=FileSystemLoader(templates_dir), cache_size=0)

def render_template(name, context):
    template = jinja_env.get_template(name)
    return HTMLResponse(template.render(**context))

router = APIRouter()


@router.get("/")
async def index(request: Request):
    try:
        return render_template("dashboard.html", {"request": request, "active": "dashboard"})
    except Exception as e:
        import traceback
        return HTMLResponse(
            content=f"<pre style='color:red;padding:20px;'>{traceback.format_exc()}</pre>",
            status_code=500,
        )


@router.get("/dashboard")
async def dashboard(request: Request):
    try:
        return render_template("dashboard.html", {"request": request, "active": "dashboard"})
    except Exception as e:
        import traceback
        return HTMLResponse(
            content=f"<pre style='color:red;padding:20px;'>{traceback.format_exc()}</pre>",
            status_code=500,
        )


@router.get("/api/stats")
async def api_stats(request: Request):
    db = next(get_db())
    try:
        total_users = db.query(func.count(User.id)).scalar()
        total_conversations = db.query(func.count(Conversation.id)).scalar()
        total_messages = db.query(func.count(Message.id)).scalar()
        total_kbs = db.query(func.count(KnowledgeBase.id)).scalar()
        total_kb_files = db.query(func.count(KnowledgeBaseFile.id)).scalar()

        seven_days_ago = datetime.utcnow() - timedelta(days=7)
        new_users_7d = db.query(func.count(User.id)).filter(User.created_at >= seven_days_ago).scalar()
        new_messages_7d = db.query(func.count(Message.id)).filter(Message.created_at >= seven_days_ago).scalar()

        recent_messages = (
            db.query(Message, User.email)
            .join(Conversation, Message.conversation_id == Conversation.id)
            .join(User, Conversation.user_id == User.id)
            .order_by(desc(Message.created_at))
            .limit(20)
            .all()
        )

        message_trend = (
            db.query(
                func.date(Message.created_at).label("date"),
                func.count(Message.id).label("count"),
            )
            .filter(Message.created_at >= seven_days_ago)
            .group_by(func.date(Message.created_at))
            .order_by("date")
            .all()
        )

        user_trend = (
            db.query(
                func.date(User.created_at).label("date"),
                func.count(User.id).label("count"),
            )
            .filter(User.created_at >= seven_days_ago)
            .group_by(func.date(User.created_at))
            .order_by("date")
            .all()
        )

        recent_data = []
        for msg, email in recent_messages:
            recent_data.append({
                "id": msg.id,
                "email": email,
                "role": msg.role,
                "content": (msg.content[:100] + "...") if len(msg.content) > 100 else msg.content,
                "created_at": msg.created_at.strftime("%Y-%m-%d %H:%M:%S") if msg.created_at else "",
            })

        return {
            "total_users": total_users,
            "total_conversations": total_conversations,
            "total_messages": total_messages,
            "total_kbs": total_kbs,
            "total_kb_files": total_kb_files,
            "new_users_7d": new_users_7d,
            "new_messages_7d": new_messages_7d,
            "recent_messages": recent_data,
            "message_trend": [
                {"date": str(row.date), "count": row.count} for row in message_trend
            ],
            "user_trend": [
                {"date": str(row.date), "count": row.count} for row in user_trend
            ],
        }
    finally:
        db.close()


@router.get("/users")
async def users_page(request: Request, page: int = 1, search: str = ""):
    return render_template("users.html", {"request": request, "active": "users", "page": page, "search": search})


@router.get("/api/users")
async def api_users(request: Request, page: int = 1, search: str = "", per_page: int = 15):
    db = next(get_db())
    try:
        query = db.query(User)
        if search:
            query = query.filter(
                (User.email.contains(search)) | (User.nickname.contains(search))
            )
        total = query.count()
        total_pages = math.ceil(total / per_page) if total > 0 else 1
        users = (
            query.order_by(desc(User.created_at))
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )
        return {
            "users": [
                {
                    "id": u.id,
                    "email": u.email,
                    "nickname": u.nickname,
                    "avatar": u.avatar,
                    "created_at": u.created_at.strftime("%Y-%m-%d %H:%M:%S") if u.created_at else "",
                    "updated_at": u.updated_at.strftime("%Y-%m-%d %H:%M:%S") if u.updated_at else "",
                }
                for u in users
            ],
            "total": total,
            "total_pages": total_pages,
            "page": page,
            "per_page": per_page,
        }
    finally:
        db.close()


@router.get("/users/{user_id}")
async def user_detail_page(request: Request, user_id: int):
    db = next(get_db())
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="用户不存在")
        conv_count = db.query(func.count(Conversation.id)).filter(Conversation.user_id == user_id).scalar()
        msg_count = (
            db.query(func.count(Message.id))
            .join(Conversation, Message.conversation_id == Conversation.id)
            .filter(Conversation.user_id == user_id)
            .scalar()
        )
        kb_count = db.query(func.count(KnowledgeBase.id)).filter(KnowledgeBase.user_id == user_id).scalar()
        return render_template(
            "user_detail.html",
            {
                "request": request,
                "active": "users",
                "user": user,
                "conv_count": conv_count,
                "msg_count": msg_count,
                "kb_count": kb_count,
            },
        )
    finally:
        db.close()


@router.get("/api/users/{user_id}/conversations")
async def api_user_conversations(request: Request, user_id: int, page: int = 1, per_page: int = 15):
    db = next(get_db())
    try:
        query = db.query(Conversation).filter(Conversation.user_id == user_id)
        total = query.count()
        total_pages = math.ceil(total / per_page) if total > 0 else 1
        conversations = (
            query.order_by(desc(Conversation.updated_at))
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )
        result = []
        for c in conversations:
            msg_count = db.query(func.count(Message.id)).filter(Message.conversation_id == c.id).scalar()
            result.append({
                "id": c.id,
                "title": c.title,
                "thread_id": c.thread_id,
                "message_count": msg_count,
                "created_at": c.created_at.strftime("%Y-%m-%d %H:%M:%S") if c.created_at else "",
                "updated_at": c.updated_at.strftime("%Y-%m-%d %H:%M:%S") if c.updated_at else "",
            })
        return {
            "conversations": result,
            "total": total,
            "total_pages": total_pages,
            "page": page,
        }
    finally:
        db.close()


@router.get("/conversations")
async def conversations_page(request: Request, page: int = 1, search: str = ""):
    return render_template(
        "conversations.html", {"request": request, "active": "conversations", "page": page, "search": search}
    )


@router.get("/api/conversations")
async def api_conversations(request: Request, page: int = 1, search: str = "", per_page: int = 15):
    db = next(get_db())
    try:
        query = db.query(Conversation).join(User, Conversation.user_id == User.id)
        if search:
            query = query.filter(
                (Conversation.title.contains(search)) | (User.email.contains(search))
            )
        total = query.count()
        total_pages = math.ceil(total / per_page) if total > 0 else 1
        conversations = (
            query.order_by(desc(Conversation.updated_at))
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )
        result = []
        for c in conversations:
            msg_count = db.query(func.count(Message.id)).filter(Message.conversation_id == c.id).scalar()
            result.append({
                "id": c.id,
                "user_email": c.user.email if c.user else "",
                "title": c.title,
                "thread_id": c.thread_id,
                "message_count": msg_count,
                "created_at": c.created_at.strftime("%Y-%m-%d %H:%M:%S") if c.created_at else "",
                "updated_at": c.updated_at.strftime("%Y-%m-%d %H:%M:%S") if c.updated_at else "",
            })
        return {
            "conversations": result,
            "total": total,
            "total_pages": total_pages,
            "page": page,
        }
    finally:
        db.close()


@router.get("/conversations/{conv_id}")
async def conversation_detail_page(request: Request, conv_id: int):
    db = next(get_db())
    try:
        conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
        if not conv:
            raise HTTPException(status_code=404, detail="对话不存在")
        user = db.query(User).filter(User.id == conv.user_id).first()
        messages = (
            db.query(Message)
            .filter(Message.conversation_id == conv_id)
            .order_by(Message.created_at)
            .all()
        )
        return render_template(
            "conversation_detail.html",
            {
                "request": request,
                "active": "conversations",
                "conversation": conv,
                "user": user,
                "messages": messages,
            },
        )
    finally:
        db.close()


@router.get("/knowledge")
async def knowledge_page(request: Request, page: int = 1, search: str = ""):
    return render_template(
        "knowledge.html", {"request": request, "active": "knowledge", "page": page, "search": search}
    )


@router.get("/api/knowledge")
async def api_knowledge(request: Request, page: int = 1, search: str = "", per_page: int = 15):
    db = next(get_db())
    try:
        query = db.query(KnowledgeBase).join(User, KnowledgeBase.user_id == User.id)
        if search:
            query = query.filter(
                (KnowledgeBase.name.contains(search)) | (User.email.contains(search))
            )
        total = query.count()
        total_pages = math.ceil(total / per_page) if total > 0 else 1
        kbs = (
            query.order_by(desc(KnowledgeBase.created_at))
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )
        result = []
        for kb in kbs:
            file_count = db.query(func.count(KnowledgeBaseFile.id)).filter(KnowledgeBaseFile.kb_id == kb.id).scalar()
            result.append({
                "id": kb.id,
                "user_email": kb.user.email if kb.user else "",
                "name": kb.name,
                "collection_name": kb.collection_name,
                "description": kb.description,
                "file_count": file_count,
                "created_at": kb.created_at.strftime("%Y-%m-%d %H:%M:%S") if kb.created_at else "",
                "updated_at": kb.updated_at.strftime("%Y-%m-%d %H:%M:%S") if kb.updated_at else "",
            })
        return {
            "knowledge_bases": result,
            "total": total,
            "total_pages": total_pages,
            "page": page,
        }
    finally:
        db.close()


@router.get("/knowledge/{kb_id}")
async def knowledge_detail_page(request: Request, kb_id: int):
    db = next(get_db())
    try:
        kb = db.query(KnowledgeBase).filter(KnowledgeBase.id == kb_id).first()
        if not kb:
            raise HTTPException(status_code=404, detail="知识库不存在")
        user = db.query(User).filter(User.id == kb.user_id).first()
        files = db.query(KnowledgeBaseFile).filter(KnowledgeBaseFile.kb_id == kb_id).all()
        return render_template(
            "knowledge_detail.html",
            {
                "request": request,
                "active": "knowledge",
                "kb": kb,
                "user": user,
                "files": files,
            },
        )
    finally:
        db.close()


@router.get("/verification-codes")
async def verification_codes_page(request: Request, page: int = 1):
    return render_template(
        "verification_codes.html", {"request": request, "active": "verification", "page": page}
    )


@router.get("/api/verification-codes")
async def api_verification_codes(request: Request, page: int = 1, per_page: int = 15):
    db = next(get_db())
    try:
        query = db.query(VerificationCode)
        total = query.count()
        total_pages = math.ceil(total / per_page) if total > 0 else 1
        codes = (
            query.order_by(desc(VerificationCode.created_at))
            .offset((page - 1) * per_page)
            .limit(per_page)
            .all()
        )
        return {
            "codes": [
                {
                    "id": c.id,
                    "email": c.email,
                    "code": c.code,
                    "purpose": c.purpose,
                    "used": c.used,
                    "expires_at": c.expires_at.strftime("%Y-%m-%d %H:%M:%S") if c.expires_at else "",
                    "created_at": c.created_at.strftime("%Y-%m-%d %H:%M:%S") if c.created_at else "",
                }
                for c in codes
            ],
            "total": total,
            "total_pages": total_pages,
            "page": page,
        }
    finally:
        db.close()


@router.delete("/api/conversations/{conv_id}")
async def api_delete_conversation(request: Request, conv_id: int):
    db = next(get_db())
    try:
        conv = db.query(Conversation).filter(Conversation.id == conv_id).first()
        if not conv:
            raise HTTPException(status_code=404, detail="对话不存在")
        db.query(Message).filter(Message.conversation_id == conv_id).delete()
        db.delete(conv)
        db.commit()
        return {"ok": True}
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="删除失败")
    finally:
        db.close()


@router.delete("/api/knowledge/{kb_id}")
async def api_delete_knowledge(request: Request, kb_id: int):
    db = next(get_db())
    try:
        kb = db.query(KnowledgeBase).filter(KnowledgeBase.id == kb_id).first()
        if not kb:
            raise HTTPException(status_code=404, detail="知识库不存在")
        db.query(KnowledgeBaseFile).filter(KnowledgeBaseFile.kb_id == kb_id).delete()
        db.delete(kb)
        db.commit()
        return {"ok": True}
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="删除失败")
    finally:
        db.close()


@router.delete("/api/users/{user_id}")
async def api_delete_user(request: Request, user_id: int):
    db = next(get_db())
    try:
        user = db.query(User).filter(User.id == user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="用户不存在")

        kb_ids = [row[0] for row in db.query(KnowledgeBase.id).filter(KnowledgeBase.user_id == user_id).all()]
        for kb_id in kb_ids:
            db.query(KnowledgeBaseFile).filter(KnowledgeBaseFile.kb_id == kb_id).delete()
            db.query(KnowledgeBase).filter(KnowledgeBase.id == kb_id).delete()

        conv_ids = [row[0] for row in db.query(Conversation.id).filter(Conversation.user_id == user_id).all()]
        for conv_id in conv_ids:
            db.query(Message).filter(Message.conversation_id == conv_id).delete()
        db.query(Conversation).filter(Conversation.user_id == user_id).delete()

        db.query(VerificationCode).filter(VerificationCode.email == user.email).delete()
        db.delete(user)
        db.commit()
        return {"ok": True}
    except Exception:
        db.rollback()
        raise HTTPException(status_code=500, detail="删除失败")
    finally:
        db.close()
