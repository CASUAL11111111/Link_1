import json
import uuid
from typing import AsyncGenerator

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.database import get_db, async_session
from app.middleware.auth_middleware import get_current_user
from app.models.user import User
from app.models.conversation import Conversation, Message
from app.core.config import settings
from app.tools.bigdata_tools import get_bigdata_tools

from langchain.agents import create_agent
from langchain_openai import ChatOpenAI
from langgraph.checkpoint.memory import InMemorySaver
from langchain_core.messages import HumanMessage

router = APIRouter(prefix="/bigdata", tags=["bigdata_agent"])

BIGDATA_SYSTEM_PROMPT = """你是大数据智能助手，专门帮助用户查询和操作 Hadoop HDFS、Hive、MySQL 等大数据系统。

## 你的能力
- 浏览 HDFS 文件系统（列出目录、查看文件、递归遍历）
- 查询 Hive 数仓（查看数据库、表结构、执行 HiveQL 查询）
- 查询 MySQL 数据库（查看数据库、表结构、执行 SQL 查询）

## 工具使用规则
- 当用户询问 HDFS 相关问题时，使用 hdfs_ 开头的工具
- 当用户询问 Hive 相关问题时，使用 hive_ 开头的工具  
- 当用户询问 MySQL 相关问题时，使用 mysql_ 开头的工具
- 不确定时，主动询问用户需要操作哪个系统

## 常用场景
- "HDFS 根目录下有什么？" → hdfs_list_directory("/")
- "查看 HDFS 完整目录结构" → hdfs_walk
- "查看某张 Hive 表的字段" → hive_describe_table
- "查询 Hive 数据" → hive_query
- "MySQL 有哪些数据库？" → mysql_show_databases
- "查看 MySQL 表结构" → mysql_describe_table
- "用 SQL 查 MySQL 数据" → mysql_query

## 回复风格
- 中文回复，简洁清晰
- 查询结果用友好格式展示
- 如果操作失败，解释可能的原因并给出建议
- 涉及安全限制的操作（如 INSERT/UPDATE/DELETE）需要提醒用户"""


class BigDataChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    conversation_id: str = Field(default="")


class BigDataConversationCreate(BaseModel):
    title: str = Field(default="大数据对话")


class BigDataConversationResponse(BaseModel):
    id: int
    title: str
    thread_id: str
    created_at: str
    updated_at: str

    model_config = {"from_attributes": True}


class BigDataMessageResponse(BaseModel):
    id: int
    conversation_id: int
    role: str
    content: str
    created_at: str

    model_config = {"from_attributes": True}


class BigDataConversationDetailResponse(BigDataConversationResponse):
    messages: list[BigDataMessageResponse]


class BigDataUpdateTitleRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)


_bigdata_checkpointer = InMemorySaver()


def _get_bigdata_llm():
    return ChatOpenAI(
        model="qwen3.7-max",
        api_key=settings.DASHSCOPE_API_KEY,
        base_url="https://dashscope.aliyuncs.com/compatible-mode/v1",
        temperature=0.7,
        max_tokens=4096,
    )


async def _get_bigdata_agent(thread_id: str):
    llm = _get_bigdata_llm()
    tools = get_bigdata_tools()
    tool_names = [t.name for t in tools]
    print(f"[BigDataAgent] Creating agent with {len(tools)} tools: {tool_names}")

    agent = create_agent(
        model=llm,
        tools=tools,
        system_prompt=BIGDATA_SYSTEM_PROMPT,
        checkpointer=_bigdata_checkpointer,
    )
    return agent


async def _stream_bigdata_chat(
    thread_id: str,
    message: str,
) -> AsyncGenerator[dict, None]:
    if not settings.DASHSCOPE_API_KEY:
        yield {
            "type": "error",
            "content": "AI 服务未配置。请在 backend/.env 中设置 DASHSCOPE_API_KEY。",
        }
        yield {"type": "done", "content": "", "tool_calls": "[]"}
        return

    agent = await _get_bigdata_agent(thread_id)
    config = {"configurable": {"thread_id": thread_id}, "recursion_limit": 50}

    user_msg = HumanMessage(content=message)

    full_response = ""
    tool_events = []
    in_thinking = False
    thinking_buffer = ""

    def process_content_chunk(chunk_content: str):
        nonlocal in_thinking, thinking_buffer, full_response
        results = []
        remaining = chunk_content

        while remaining:
            if not in_thinking:
                think_start = remaining.find("<think>")
                if think_start == -1:
                    results.append({"type": "token", "content": remaining})
                    full_response += remaining
                    break
                else:
                    if think_start > 0:
                        results.append({"type": "token", "content": remaining[:think_start]})
                        full_response += remaining[:think_start]
                    in_thinking = True
                    remaining = remaining[think_start + 7:]
            else:
                think_end = remaining.find("</think>")
                if think_end == -1:
                    thinking_buffer += remaining
                    results.append({"type": "thinking", "content": remaining})
                    break
                else:
                    thinking_buffer += remaining[:think_end]
                    results.append({"type": "thinking", "content": remaining[:think_end]})
                    in_thinking = False
                    remaining = remaining[think_end + 8:]

        return results

    try:
        async for event in agent.astream_events(
            {"messages": [user_msg]}, config=config, version="v2"
        ):
            event_type = event.get("event", "")

            if event_type == "on_chat_model_stream":
                chunk = event.get("data", {}).get("chunk")
                if not chunk:
                    continue
                if hasattr(chunk, "content") and chunk.content:
                    chunk_content = chunk.content
                    if isinstance(chunk_content, list):
                        chunk_content = "".join(
                            item.get("text", "") if isinstance(item, dict) else str(item)
                            for item in chunk_content
                        )
                    events = process_content_chunk(chunk_content)
                    for evt in events:
                        yield evt

            elif event_type == "on_tool_start":
                tool_name = event.get("name", "unknown")
                tool_input = event.get("data", {}).get("input", {})
                tool_events.append({
                    "name": tool_name,
                    "input": json.dumps(tool_input, ensure_ascii=False),
                    "status": "running",
                })
                yield {
                    "type": "tool_start",
                    "name": tool_name,
                    "input": json.dumps(tool_input, ensure_ascii=False),
                }

            elif event_type == "on_tool_end":
                tool_name = event.get("name", "unknown")
                tool_output = event.get("data", {}).get("output", "")
                tool_output_str = str(tool_output) if tool_output else ""
                for te in tool_events:
                    if te["name"] == tool_name and te["status"] == "running":
                        te["output"] = tool_output_str
                        te["status"] = "done"
                        break
                yield {
                    "type": "tool_end",
                    "name": tool_name,
                    "output": tool_output_str,
                }

            elif event_type == "on_tool_error":
                tool_name = event.get("name", "unknown")
                error_msg = str(event.get("data", {}).get("error", "未知错误"))
                yield {
                    "type": "tool_end",
                    "name": tool_name,
                    "output": f"工具执行出错：{error_msg}",
                }

        yield {
            "type": "done",
            "content": full_response,
            "tool_calls": json.dumps(tool_events, ensure_ascii=False),
        }

    except Exception as e:
        print(f"[BigDataAgent] Stream error: {e}")
        yield {
            "type": "error",
            "content": f"对话出错：{str(e)}",
        }
        yield {
            "type": "done",
            "content": full_response,
            "tool_calls": json.dumps(tool_events, ensure_ascii=False),
        }


@router.post("/conversations", response_model=BigDataConversationResponse)
async def create_bigdata_conversation(
    body: BigDataConversationCreate,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    thread_id = str(uuid.uuid4())
    conv = Conversation(
        user_id=current_user.id,
        title=body.title,
        thread_id=f"bigdata_{thread_id}",
    )
    db.add(conv)
    await db.flush()
    await db.refresh(conv)
    return BigDataConversationResponse(
        id=conv.id,
        title=conv.title,
        thread_id=conv.thread_id,
        created_at=str(conv.created_at),
        updated_at=str(conv.updated_at),
    )


@router.get("/conversations", response_model=list[BigDataConversationResponse])
async def list_bigdata_conversations(
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(Conversation)
        .where(
            Conversation.user_id == current_user.id,
            Conversation.thread_id.like("bigdata_%"),
        )
        .order_by(Conversation.updated_at.desc())
    )
    convs = result.scalars().all()
    return [
        BigDataConversationResponse(
            id=c.id,
            title=c.title,
            thread_id=c.thread_id,
            created_at=str(c.created_at),
            updated_at=str(c.updated_at),
        )
        for c in convs
    ]


@router.get("/conversations/{conv_id}", response_model=BigDataConversationDetailResponse)
async def get_bigdata_conversation(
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
    return BigDataConversationDetailResponse(
        id=conv.id,
        title=conv.title,
        thread_id=conv.thread_id,
        created_at=str(conv.created_at),
        updated_at=str(conv.updated_at),
        messages=[
            BigDataMessageResponse(
                id=m.id,
                conversation_id=m.conversation_id,
                role=m.role,
                content=m.content,
                created_at=str(m.created_at),
            )
            for m in msgs
        ],
    )


@router.patch("/conversations/{conv_id}", response_model=BigDataConversationResponse)
async def update_bigdata_conversation(
    conv_id: int,
    body: BigDataUpdateTitleRequest,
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
    return BigDataConversationResponse(
        id=conv.id,
        title=conv.title,
        thread_id=conv.thread_id,
        created_at=str(conv.created_at),
        updated_at=str(conv.updated_at),
    )


@router.delete("/conversations/{conv_id}")
async def delete_bigdata_conversation(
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
async def bigdata_chat_stream(
    body: BigDataChatRequest,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    result = await db.execute(
        select(Conversation).where(
            Conversation.id == int(body.conversation_id),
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
    )
    db.add(user_msg)
    await db.flush()

    conv_thread_id = conv.thread_id
    conv_id = conv.id
    user_message = body.message

    try:
        await db.commit()
    except Exception:
        await db.rollback()
        raise

    async def event_generator():
        ai_content = ""
        ai_tool_calls = "[]"

        async for event in _stream_bigdata_chat(
            thread_id=conv_thread_id,
            message=user_message,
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
