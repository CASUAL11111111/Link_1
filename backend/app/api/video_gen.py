import asyncio
import logging
import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from typing import List, Optional

from app.core.config import settings
from app.middleware.auth_middleware import get_current_user
from app.models.user import User

logger = logging.getLogger(__name__)
router = APIRouter(tags=["video-gen"])

VIDEO_SYNTHESIS_URL = "https://dashscope.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis"
TASK_QUERY_URL = "https://dashscope.aliyuncs.com/api/v1/tasks"


class MediaItem(BaseModel):
    type: str = Field(..., description="素材类型: first_frame/last_frame/driving_audio/first_clip")
    url: str = Field(..., description="素材URL或Base64数据")


class VideoGenerationRequest(BaseModel):
    prompt: Optional[str] = Field("", description="正向提示词")
    negative_prompt: Optional[str] = Field("", description="反向提示词")
    media: List[MediaItem] = Field(..., description="媒体素材列表", min_length=1)
    resolution: Optional[str] = Field("1080P", description="视频分辨率: 720P/1080P")
    duration: Optional[int] = Field(5, description="视频时长(秒)", ge=2, le=15)
    prompt_extend: Optional[bool] = Field(True, description="是否开启提示词智能改写")
    watermark: Optional[bool] = Field(False, description="是否添加水印")
    seed: Optional[int] = Field(None, description="随机种子")


class VideoGenerationResponse(BaseModel):
    success: bool
    video_url: Optional[str] = None
    task_id: Optional[str] = None
    request_id: Optional[str] = None
    orig_prompt: Optional[str] = None
    error_code: Optional[str] = None
    error: Optional[str] = None


class TaskQueryResponse(BaseModel):
    success: bool
    task_id: str
    task_status: str
    video_url: Optional[str] = None
    error: Optional[str] = None


VALID_MEDIA_COMBINATIONS = [
    {"first_frame"},
    {"first_frame", "driving_audio"},
    {"first_frame", "last_frame"},
    {"first_frame", "last_frame", "driving_audio"},
    {"first_clip"},
    {"first_clip", "last_frame"},
]


def validate_media_combination(media: List[MediaItem]) -> bool:
    types_set = {m.type for m in media}
    for valid_set in VALID_MEDIA_COMBINATIONS:
        if types_set == valid_set:
            return True
    return False


async def create_video_task(
    client: httpx.AsyncClient,
    model: str,
    prompt: str,
    negative_prompt: str,
    media: List[dict],
    resolution: str,
    duration: int,
    prompt_extend: bool,
    watermark: bool,
    seed: Optional[int],
) -> dict:
    request_body = {
        "model": model,
        "input": {
            "prompt": prompt,
            "media": media,
        },
        "parameters": {
            "resolution": resolution,
            "duration": duration,
            "prompt_extend": prompt_extend,
            "watermark": watermark,
        },
    }

    if negative_prompt:
        request_body["input"]["negative_prompt"] = negative_prompt
    if seed is not None:
        request_body["parameters"]["seed"] = seed

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {settings.DASHSCOPE_API_KEY}",
        "X-DashScope-Async": "enable",
    }

    resp = await client.post(VIDEO_SYNTHESIS_URL, json=request_body, headers=headers)
    result = resp.json()

    logger.info(f"Video task creation response status={resp.status_code}")

    if resp.status_code != 200:
        err_code = result.get("code", "Unknown")
        err_msg = result.get("message", "Unknown error")
        raise HTTPException(status_code=500, detail=f"创建视频任务失败: [{err_code}] {err_msg}")

    if "code" in result and result.get("code"):
        err_code = result.get("code", "")
        err_msg = result.get("message", "Unknown error")
        raise HTTPException(status_code=500, detail=f"创建视频任务失败: [{err_code}] {err_msg}")

    return result


async def poll_video_task(
    client: httpx.AsyncClient,
    task_id: str,
    max_wait_seconds: int = 600,
    poll_interval: float = 10.0,
) -> dict:
    headers = {
        "Authorization": f"Bearer {settings.DASHSCOPE_API_KEY}",
    }

    elapsed = 0.0
    while elapsed < max_wait_seconds:
        resp = await client.get(f"{TASK_QUERY_URL}/{task_id}", headers=headers)
        result = resp.json()

        task_status = result.get("output", {}).get("task_status", "UNKNOWN")

        if task_status == "SUCCEEDED":
            return result
        elif task_status == "FAILED":
            output = result.get("output", {})
            err_code = output.get("code", "TaskFailed")
            err_msg = output.get("message", "任务执行失败")
            raise HTTPException(status_code=500, detail=f"视频生成失败: [{err_code}] {err_msg}")
        elif task_status == "CANCELED":
            raise HTTPException(status_code=500, detail="视频生成任务已取消")
        elif task_status == "UNKNOWN":
            raise HTTPException(status_code=500, detail=f"任务状态未知，task_id可能已过期: {task_id}")

        logger.info(f"Video task {task_id} status: {task_status}, elapsed: {elapsed:.0f}s")
        await asyncio.sleep(poll_interval)
        elapsed += poll_interval

    raise HTTPException(status_code=500, detail="视频生成超时，请稍后重试")


@router.post("/video-generation", response_model=VideoGenerationResponse)
async def video_generation(
    body: VideoGenerationRequest,
    current_user: User = Depends(get_current_user),
):
    if not settings.DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="DashScope API Key 未配置")

    if not validate_media_combination(body.media):
        raise HTTPException(
            status_code=400,
            detail=f"无效的素材组合，支持的组合: 首帧, 首帧+音频, 首帧+尾帧, 首帧+尾帧+音频, 首段视频, 首段视频+尾帧"
        )

    media_list = [{"type": m.type, "url": m.url} for m in body.media]

    async with httpx.AsyncClient(timeout=30.0) as client:
        create_result = await create_video_task(
            client=client,
            model="wan2.7-i2v-2026-04-25",
            prompt=body.prompt or "",
            negative_prompt=body.negative_prompt or "",
            media=media_list,
            resolution=body.resolution or "1080P",
            duration=body.duration or 5,
            prompt_extend=body.prompt_extend if body.prompt_extend is not None else True,
            watermark=body.watermark if body.watermark is not None else False,
            seed=body.seed,
        )

        task_id = create_result.get("output", {}).get("task_id")
        request_id = create_result.get("request_id")

        if not task_id:
            raise HTTPException(status_code=500, detail="未获取到任务ID")

        logger.info(f"Video generation task created: {task_id}")

        return VideoGenerationResponse(
            success=True,
            video_url=None,
            task_id=task_id,
            request_id=request_id,
            orig_prompt=None,
        )


@router.get("/video-task/{task_id}", response_model=TaskQueryResponse)
async def query_video_task(
    task_id: str,
    current_user: User = Depends(get_current_user),
):
    if not settings.DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="DashScope API Key 未配置")

    headers = {
        "Authorization": f"Bearer {settings.DASHSCOPE_API_KEY}",
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        resp = await client.get(f"{TASK_QUERY_URL}/{task_id}", headers=headers)
        result = resp.json()

        if resp.status_code != 200:
            err_msg = result.get("message", "查询任务失败")
            return TaskQueryResponse(
                success=False,
                task_id=task_id,
                task_status="UNKNOWN",
                error=err_msg,
            )

        output = result.get("output", {})
        task_status = output.get("task_status", "UNKNOWN")
        video_url = output.get("video_url")
        error_msg = None

        if task_status == "FAILED":
            error_msg = output.get("message", "任务执行失败")
        elif task_status == "CANCELED":
            error_msg = "任务已取消"

        return TaskQueryResponse(
            success=True,
            task_id=task_id,
            task_status=task_status,
            video_url=video_url,
            error=error_msg,
        )
