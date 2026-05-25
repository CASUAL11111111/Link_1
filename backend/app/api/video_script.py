import json
import logging
import httpx
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from typing import List, Optional

from app.core.config import settings
from app.middleware.auth_middleware import get_current_user
from app.models.user import User

logger = logging.getLogger(__name__)
router = APIRouter(tags=["video-script"])

DASHSCOPE_CHAT_URL = "https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation"

VIDEO_TYPE_SYSTEM_PROMPTS = {
    "travel": """你是一位专业的旅游视频脚本策划师。请根据用户的需求生成旅游类视频脚本。
脚本应包含：
1. 开场白（5-10秒）：吸引观众注意力的开场
2. 主体内容（30-60秒）：按时间线或景点顺序描述画面和旁白
3. 结尾（5-10秒）：总结或号召行动

每个场景需要包含：
- 画面描述（视觉元素、镜头运动）
- 旁白文案
- 背景音乐建议
- 时长标注

请以清晰的结构输出，方便用户直接用于视频制作。""",

    "nature": """你是一位专业的自然风光视频脚本策划师。请根据用户的需求生成自然风光类视频脚本。
脚本应包含：
1. 开场白（5-10秒）：展现自然之美的震撼开场
2. 主体内容（30-60秒）：按时间线或场景变换描述画面和旁白
3. 结尾（5-10秒）：升华主题或引发思考

每个场景需要包含：
- 画面描述（光影变化、季节特征、镜头运动）
- 旁白文案（诗意、抒情）
- 背景音乐建议（自然音效、轻音乐）
- 时长标注

请以清晰的结构输出，方便用户直接用于视频制作。""",

    "food": """你是一位专业的美食视频脚本策划师。请根据用户的需求生成美食类视频脚本。
脚本应包含：
1. 开场白（5-10秒）：展示美食的诱人画面
2. 主体内容（30-60秒）：按制作步骤或品尝顺序描述画面和旁白
3. 结尾（5-10秒）：总结或推荐

每个场景需要包含：
- 画面描述（食材特写、烹饪过程、成品展示）
- 旁白文案（描述口感、味道、制作技巧）
- 背景音乐建议（轻快、温馨）
- 时长标注

请以清晰的结构输出，方便用户直接用于视频制作。""",

    "dance": """你是一位专业的舞蹈视频脚本策划师。请根据用户的需求生成舞蹈类视频脚本。
脚本应包含：
1. 开场白（5-10秒）：舞者亮相或音乐前奏
2. 主体内容（30-60秒）：按舞蹈段落描述动作和画面
3. 结尾（5-10秒）：定格造型或谢幕

每个场景需要包含：
- 画面描述（舞蹈动作、队形变化、镜头运动）
- 旁白文案（可选，舞蹈视频通常以音乐为主）
- 背景音乐建议（节奏、风格）
- 时长标注

请以清晰的结构输出，方便用户直接用于视频制作。""",

    "tech": """你是一位专业的科技产品视频脚本策划师。请根据用户的需求生成科技类视频脚本。
脚本应包含：
1. 开场白（5-10秒）：产品亮相或痛点引入
2. 主体内容（30-60秒）：按功能点或使用场景描述画面和旁白
3. 结尾（5-10秒）：总结卖点或购买引导

每个场景需要包含：
- 画面描述（产品特写、使用场景、动画效果）
- 旁白文案（功能介绍、优势说明）
- 背景音乐建议（科技感、现代感）
- 时长标注

请以清晰的结构输出，方便用户直接用于视频制作。""",

    "education": """你是一位专业的教育类视频脚本策划师。请根据用户的需求生成教育类视频脚本。
脚本应包含：
1. 开场白（5-10秒）：引入主题或提出问题
2. 主体内容（30-60秒）：按知识点顺序讲解
3. 结尾（5-10秒）：总结要点或布置思考

每个场景需要包含：
- 画面描述（板书、动画演示、实物展示）
- 旁白文案（知识点讲解、举例说明）
- 背景音乐建议（轻柔、不干扰学习）
- 时长标注

请以清晰的结构输出，方便用户直接用于视频制作。""",

    "vlog": """你是一位专业的Vlog视频脚本策划师。请根据用户的需求生成Vlog类视频脚本。
脚本应包含：
1. 开场白（5-10秒）：打招呼或引入主题
2. 主体内容（30-60秒）：按时间线或事件顺序记录
3. 结尾（5-10秒）：总结感受或互动引导

每个场景需要包含：
- 画面描述（自拍视角、环境展示、互动画面）
- 旁白文案（个人感受、故事讲述）
- 背景音乐建议（轻松、日常）
- 时长标注

请以清晰的结构输出，方便用户直接用于视频制作。""",

    "commercial": """你是一位专业的商业广告视频脚本策划师。请根据用户的需求生成商业广告类视频脚本。
脚本应包含：
1. 开场白（5-10秒）：吸引注意或制造悬念
2. 主体内容（30-60秒）：产品展示、品牌故事或情感共鸣
3. 结尾（5-10秒）：品牌露出、口号或购买引导

每个场景需要包含：
- 画面描述（产品特写、场景布置、演员表演）
- 旁白文案（品牌故事、产品卖点、情感诉求）
- 背景音乐建议（根据品牌调性选择）
- 时长标注

请以清晰的结构输出，方便用户直接用于视频制作。""",
}

DEFAULT_SYSTEM_PROMPT = """你是一位专业的视频脚本策划师。请根据用户的需求生成视频脚本。
脚本应包含：
1. 开场白（5-10秒）
2. 主体内容（30-60秒）
3. 结尾（5-10秒）

每个场景需要包含：
- 画面描述
- 旁白文案
- 背景音乐建议
- 时长标注

请以清晰的结构输出，方便用户直接用于视频制作。"""


class ScriptChatRequest(BaseModel):
    message: str = Field(..., description="用户消息")
    video_type: Optional[str] = Field(None, description="视频类型")
    conversation_id: Optional[str] = Field(None, description="会话ID，用于多轮对话")


class ScriptChatResponse(BaseModel):
    success: bool
    content: str = ""
    conversation_id: str = ""
    error: Optional[str] = None


class TextRewriteRequest(BaseModel):
    text: str = Field(..., description="需要改写的文本")


class TextRewriteResponse(BaseModel):
    success: bool
    rewritten_text: str = ""
    error: Optional[str] = None


async def call_chat_model(
    client: httpx.AsyncClient,
    system_prompt: str,
    messages: List[dict],
) -> str:
    request_body = {
        "model": "qwen3.7-max",
        "input": {
            "messages": [
                {"role": "system", "content": system_prompt},
                *messages,
            ]
        },
        "parameters": {
            "result_format": "message",
        },
    }

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {settings.DASHSCOPE_API_KEY}",
    }

    resp = await client.post(DASHSCOPE_CHAT_URL, json=request_body, headers=headers)
    result = resp.json()

    if "code" in result and result.get("code") and result.get("code") != "ok":
        err_msg = result.get("message", "Unknown error")
        raise HTTPException(status_code=500, detail=f"调用模型失败: {err_msg}")

    if resp.status_code != 200:
        err_msg = result.get("message", "Unknown error")
        raise HTTPException(status_code=500, detail=f"调用模型失败: {err_msg}")

    output = result.get("output", {})
    choices = output.get("choices", [])
    if not choices:
        raise HTTPException(status_code=500, detail="模型未返回内容")

    message = choices[0].get("message", {})
    return message.get("content", "")


async def call_chat_model_stream(
    system_prompt: str,
    messages: List[dict],
):
    request_body = {
        "model": "qwen3.7-max",
        "input": {
            "messages": [
                {"role": "system", "content": system_prompt},
                *messages,
            ]
        },
        "parameters": {
            "result_format": "message",
            "incremental_output": True,
        },
    }

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {settings.DASHSCOPE_API_KEY}",
        "X-DashScope-SSE": "enable",
    }

    async with httpx.AsyncClient(timeout=120.0) as client:
        async with client.stream(
            "POST", DASHSCOPE_CHAT_URL, json=request_body, headers=headers
        ) as resp:
            if resp.status_code != 200:
                error_text = await resp.aread()
                raise HTTPException(status_code=500, detail=f"调用模型失败: {error_text.decode()}")

            async for line in resp.aiter_lines():
                if not line or not line.startswith("data:"):
                    continue
                data_str = line[5:].strip()
                if data_str == "[DONE]":
                    break
                try:
                    data = json.loads(data_str)
                    choices = data.get("output", {}).get("choices", [])
                    if choices:
                        delta = choices[0].get("message", {}).get("content", "")
                        if delta:
                            yield f"data: {json.dumps({'content': delta}, ensure_ascii=False)}\n\n"
                except json.JSONDecodeError:
                    continue


@router.post("/video-script/chat")
async def video_script_chat(
    body: ScriptChatRequest,
    current_user: User = Depends(get_current_user),
):
    if not settings.DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="DashScope API Key 未配置")

    system_prompt = VIDEO_TYPE_SYSTEM_PROMPTS.get(body.video_type, DEFAULT_SYSTEM_PROMPT)

    messages = [{"role": "user", "content": body.message}]

    async with httpx.AsyncClient(timeout=120.0) as client:
        content = await call_chat_model(client, system_prompt, messages)

    return ScriptChatResponse(
        success=True,
        content=content,
        conversation_id=body.conversation_id or "",
    )


@router.post("/video-script/chat/stream")
async def video_script_chat_stream(
    body: ScriptChatRequest,
    current_user: User = Depends(get_current_user),
):
    if not settings.DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="DashScope API Key 未配置")

    system_prompt = VIDEO_TYPE_SYSTEM_PROMPTS.get(body.video_type, DEFAULT_SYSTEM_PROMPT)
    messages = [{"role": "user", "content": body.message}]

    return StreamingResponse(
        call_chat_model_stream(system_prompt, messages),
        media_type="text/event-stream",
    )


@router.post("/video-script/rewrite")
async def text_rewrite(
    body: TextRewriteRequest,
    current_user: User = Depends(get_current_user),
):
    if not settings.DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="DashScope API Key 未配置")

    system_prompt = """你是一位专业的视频提示词优化师。请将用户输入的简单描述改写为详细、专业的视频生成提示词。

改写要求：
1. 补充画面细节（光影、色彩、构图）
2. 添加镜头运动描述（推、拉、摇、移）
3. 增强氛围和情感表达
4. 保持用户原始意图不变
5. 输出简洁，不超过200字

只输出改写后的提示词，不要添加其他说明。"""

    messages = [{"role": "user", "content": body.text}]

    async with httpx.AsyncClient(timeout=30.0) as client:
        rewritten = await call_chat_model(client, system_prompt, messages)

    return TextRewriteResponse(
        success=True,
        rewritten_text=rewritten,
    )
