import logging
import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import List, Optional, Tuple

from app.core.config import settings
from app.middleware.auth_middleware import get_current_user
from app.models.user import User

logger = logging.getLogger(__name__)
router = APIRouter(tags=["image-gen"])

DASHSCOPE_URL = "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation"


class TextToImageRequest(BaseModel):
    prompt: str = Field(..., description="正向提示词")
    negative_prompt: Optional[str] = Field("", description="反向提示词")
    size: Optional[str] = Field("1024*1024", description="输出分辨率")
    n: Optional[int] = Field(1, description="输出图片数量", ge=1, le=6)
    prompt_extend: Optional[bool] = Field(True, description="是否开启提示词智能改写")
    watermark: Optional[bool] = Field(False, description="是否添加水印")
    seed: Optional[int] = Field(None, description="随机种子")


class ImageEditRequest(BaseModel):
    images: List[str] = Field(..., description="输入图像Base64列表，支持1-3张", min_length=1, max_length=3)
    prompt: str = Field(..., description="编辑指令/正向提示词")
    negative_prompt: Optional[str] = Field("", description="反向提示词")
    size: Optional[str] = Field("1024*1024", description="输出分辨率")
    n: Optional[int] = Field(1, description="输出图片数量", ge=1, le=6)
    prompt_extend: Optional[bool] = Field(True, description="是否开启提示词智能改写")
    watermark: Optional[bool] = Field(False, description="是否添加水印")
    seed: Optional[int] = Field(None, description="随机种子")


class ImageGenResponse(BaseModel):
    success: bool
    images: List[str] = []
    request_id: Optional[str] = None
    error_code: Optional[str] = None
    error: Optional[str] = None


def build_content(images: Optional[List[str]], prompt: str):
    content = []
    if images:
        for img in images:
            if not img.startswith("data:"):
                img = f"data:image/png;base64,{img}"
            content.append({"image": img})
    content.append({"text": prompt})
    return content


async def call_dashscope(model: str, content: list, params: dict) -> Tuple[bool, List[str], Optional[str], Optional[str], Optional[str]]:
    request_body = {
        "model": model,
        "input": {
            "messages": [
                {
                    "role": "user",
                    "content": content,
                }
            ]
        },
        "parameters": params,
    }

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {settings.DASHSCOPE_API_KEY}",
    }

    async with httpx.AsyncClient(timeout=120.0) as client:
        resp = await client.post(DASHSCOPE_URL, json=request_body, headers=headers)
        result = resp.json()

        logger.info(f"DashScope response status={resp.status_code}")

        if "code" in result and result.get("code") and result.get("code") != "ok":
            err_code = result.get("code", "")
            err_msg = result.get("message", "Unknown error")
            logger.warning(f"DashScope error: code={err_code}, message={err_msg}")
            return False, [], result.get("request_id"), err_code, err_msg

        if resp.status_code != 200:
            err_code = result.get("code", "")
            err_msg = result.get("message", "Unknown error")
            return False, [], result.get("request_id"), err_code, err_msg

        images = []
        choices = result.get("output", {}).get("choices", [])
        for choice in choices:
            finish_reason = choice.get("finish_reason", "")
            if finish_reason in ("sensitive", "stop_sensitive", "blocked"):
                err_code = finish_reason
                err_msg = "内容审核未通过，请修改提示词后重试"
                logger.warning(f"DashScope content filter: finish_reason={finish_reason}")
                return False, [], result.get("request_id"), err_code, err_msg

            msg = choice.get("message", {})
            for item in msg.get("content", []):
                if "image" in item:
                    images.append(item["image"])

        if not images:
            logger.warning("DashScope returned no images in response")
            return False, [], result.get("request_id"), "EmptyResult", "模型未返回任何图片"

        return True, images, result.get("request_id"), None, None


@router.post("/text-to-image", response_model=ImageGenResponse)
async def text_to_image(
    body: TextToImageRequest,
    current_user: User = Depends(get_current_user),
):
    if not settings.DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="DashScope API Key 未配置")

    content = build_content(None, body.prompt)

    params = {
        "n": body.n,
        "negative_prompt": body.negative_prompt or "",
        "prompt_extend": body.prompt_extend,
        "watermark": body.watermark,
        "size": body.size,
    }
    if body.seed is not None:
        params["seed"] = body.seed

    success, images, request_id, err_code, error = await call_dashscope(
        "qwen-image-2.0-pro", content, params
    )

    return ImageGenResponse(
        success=success,
        images=images,
        request_id=request_id,
        error_code=err_code,
        error=error,
    )


class FrameGenRequest(BaseModel):
    prompt: str = Field(..., description="画面描述")
    frame_type: str = Field("first_frame", description="帧类型: first_frame 或 last_frame")
    size: Optional[str] = Field("1024*1024", description="输出分辨率")
    n: Optional[int] = Field(1, description="输出图片数量", ge=1, le=6)
    prompt_extend: Optional[bool] = Field(True, description="是否开启提示词智能改写")
    watermark: Optional[bool] = Field(False, description="是否添加水印")
    seed: Optional[int] = Field(None, description="随机种子")


@router.post("/frame-generation", response_model=ImageGenResponse)
async def frame_generation(
    body: FrameGenRequest,
    current_user: User = Depends(get_current_user),
):
    if not settings.DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="DashScope API Key 未配置")

    content = build_content(None, body.prompt)

    params = {
        "n": body.n,
        "prompt_extend": body.prompt_extend,
        "watermark": body.watermark,
        "size": body.size,
    }
    if body.seed is not None:
        params["seed"] = body.seed

    success, images, request_id, err_code, error = await call_dashscope(
        "qwen-image-2.0-pro", content, params
    )

    return ImageGenResponse(
        success=success,
        images=images,
        request_id=request_id,
        error_code=err_code,
        error=error,
    )


@router.post("/image-edit", response_model=ImageGenResponse)
async def image_edit(
    body: ImageEditRequest,
    current_user: User = Depends(get_current_user),
):
    if not settings.DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="DashScope API Key 未配置")

    content = build_content(body.images, body.prompt)

    params = {
        "n": body.n,
        "negative_prompt": body.negative_prompt or "",
        "prompt_extend": body.prompt_extend,
        "watermark": body.watermark,
        "size": body.size,
    }
    if body.seed is not None:
        params["seed"] = body.seed

    success, images, request_id, err_code, error = await call_dashscope(
        "qwen-image-2.0-pro", content, params
    )

    return ImageGenResponse(
        success=success,
        images=images,
        request_id=request_id,
        error_code=err_code,
        error=error,
    )
