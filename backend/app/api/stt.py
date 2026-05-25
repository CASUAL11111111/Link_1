import os
import tempfile

from fastapi import APIRouter, UploadFile, File, Depends, HTTPException

from app.middleware.auth_middleware import get_current_user
from app.models.user import User

router = APIRouter(prefix="/chat", tags=["stt"])


@router.post("/transcribe")
async def transcribe_audio(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
):
    """语音转文字接口。前端录制 WAV 音频上传，返回识别文字。"""
    allowed_types = ["audio/wav", "audio/mpeg", "audio/webm", "audio/ogg"]
    if file.content_type and file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail=f"不支持的音频格式，支持: {', '.join(allowed_types)}")

    content = await file.read()

    try:
        import dashscope
        from app.core.config import settings

        with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tmp:
            tmp.write(content)
            tmp_path = tmp.name

        dashscope.api_key = settings.DASHSCOPE_API_KEY

        if not settings.DASHSCOPE_API_KEY:
            return {"text": "[语音识别] DashScope API Key 未配置，请设置 DASHSCOPE_API_KEY"}

        recognition_result = dashscope.audio.asr.Transcription.async_call(
            model="fun-asr-realtime",
            file_urls=[f"file://{tmp_path}"],
        )

        os.unlink(tmp_path)

        if recognition_result.status_code == 200:
            results = recognition_result.output.get("results", [])
            text = "".join(r.get("text", "") for r in results)
            return {"text": text}
        else:
            return {"text": f"[语音识别失败] {recognition_result.message}"}

    except ImportError:
        return {"text": "[语音识别] dashscope 未安装"}
    except Exception as e:
        return {"text": f"[语音识别错误] {str(e)}"}
