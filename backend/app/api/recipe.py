import logging

from fastapi import APIRouter, Depends, HTTPException

from app.core.config import settings
from app.middleware.auth_middleware import get_current_user
from app.models.user import User
from app.schemas.recipe import RecipeRecommendRequest, RecipeRecommendResponse
from app.services.recipe_service import call_recipe_recommend

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/recipe", tags=["recipe_recommend"])


@router.post("/recommend", response_model=RecipeRecommendResponse)
async def recommend_recipe(
    body: RecipeRecommendRequest,
    current_user: User = Depends(get_current_user),
):
    if not settings.DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="DashScope API Key 未配置")

    if not body.images and not body.text_description.strip():
        raise HTTPException(status_code=400, detail="请至少上传一张菜谱图片或提供菜谱描述")

    success, recommendations, follow_up_questions, request_id, error = await call_recipe_recommend(body)

    need_more_info = False
    if success and not recommendations.strip():
        need_more_info = True
    elif success and follow_up_questions:
        need_more_info = True

    return RecipeRecommendResponse(
        success=success,
        need_more_info=need_more_info,
        follow_up_questions=follow_up_questions,
        recommendations=recommendations,
        request_id=request_id,
        error=error,
    )
