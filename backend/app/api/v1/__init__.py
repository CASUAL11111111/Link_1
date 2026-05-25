from fastapi import APIRouter

from app.api.auth import router as auth_router
from app.api.chat import router as chat_router
from app.api.kb import router as kb_router
from app.api.profile import router as profile_router
from app.api.stt import router as stt_router
from app.api.tools import router as tools_router
from app.api.image_gen import router as image_gen_router
from app.api.video_gen import router as video_gen_router
from app.api.video_script import router as video_script_router
from app.api.recipe import router as recipe_router
from app.api.bigdata_agent import router as bigdata_agent_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(chat_router)
api_router.include_router(kb_router)
api_router.include_router(profile_router)
api_router.include_router(stt_router)
api_router.include_router(tools_router)
api_router.include_router(image_gen_router)
api_router.include_router(video_gen_router)
api_router.include_router(video_script_router)
api_router.include_router(recipe_router)
api_router.include_router(bigdata_agent_router)
