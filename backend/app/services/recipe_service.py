import logging
from typing import List, Optional, Tuple

import httpx

from app.core.config import settings
from app.schemas.recipe import RecipeRecommendRequest

logger = logging.getLogger(__name__)

DASHSCOPE_CHAT_URL = "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation"

SYSTEM_PROMPT = """你是一位专业的美食顾问，擅长根据菜谱为用户推荐合适的菜品。

你的工作流程：
1. 仔细分析用户上传的菜谱图片（如有）和文字描述
2. 结合用户的用餐人数、用餐场景、口味偏好等信息
3. 给出专业、实用的菜品推荐

当用户提供的信息不足时（例如只上传了菜谱图片没有任何文字描述，或缺少用餐人数、场景、口味等关键信息），你需要：
- 先简要分析菜谱中识别到的主要食材和菜系特点
- 然后向用户提出 2-3 个具体的追问，以获取必要的补充信息
- 追问应围绕：用餐人数、用餐场景（商业宴请/朋友聚会/家庭聚餐/情侣约会等）、口味偏好（清淡/麻辣/酸甜/重口味等）、饮食禁忌等

当用户提供的信息足够时，你需要：
- 根据菜谱推荐 3-5 道搭配合理的菜品
- 每道菜说明推荐理由（与主菜谱的搭配逻辑、适合场景的原因等）
- 提供简要的烹饪建议或注意事项
- 整体推荐要考虑菜品的口味互补、营养均衡、上菜顺序

请用中文回复，语气专业且亲切。"""


def _build_content(request: RecipeRecommendRequest) -> list:
    content = []
    for img in request.images:
        if not img.startswith("data:"):
            img = f"data:image/png;base64,{img}"
        content.append({"image": img})

    user_prompt_parts = []

    if request.text_description:
        user_prompt_parts.append(f"【菜谱描述】\n{request.text_description}")

    info_parts = []
    if request.diners_count > 0:
        info_parts.append(f"用餐人数：{request.diners_count}人")
    if request.dining_scene:
        info_parts.append(f"用餐场景：{request.dining_scene}")
    if request.taste_preference:
        info_parts.append(f"口味偏好：{request.taste_preference}")
    if request.dietary_restrictions:
        info_parts.append(f"饮食禁忌/特殊要求：{request.dietary_restrictions}")
    if request.additional_info:
        info_parts.append(f"其他补充：{request.additional_info}")

    if info_parts:
        user_prompt_parts.append("【用餐信息】\n" + "\n".join(info_parts))

    if not user_prompt_parts:
        user_prompt_parts.append("请根据我上传的图片识别菜谱，并为我推荐搭配的菜品。")

    content.append({"text": "\n\n".join(user_prompt_parts)})
    return content


def _check_need_more_info(request: RecipeRecommendRequest) -> bool:
    has_image = len(request.images) > 0
    has_text = bool(request.text_description.strip())
    has_dining_info = (
        request.diners_count > 0
        or bool(request.dining_scene.strip())
        or bool(request.taste_preference.strip())
    )

    if has_image and not has_text and not has_dining_info:
        return True
    if not has_image and not has_text:
        return True
    return False


async def call_recipe_recommend(
    request: RecipeRecommendRequest,
) -> Tuple[bool, str, List[str], Optional[str], Optional[str]]:
    content = _build_content(request)

    request_body = {
        "model": "qwen3.6-plus",
        "input": {
            "messages": [
                {
                    "role": "system",
                    "content": [{"text": SYSTEM_PROMPT}],
                },
                {
                    "role": "user",
                    "content": content,
                },
            ]
        },
        "parameters": {
            "temperature": 0.7,
            "max_tokens": 20000,
        },
    }

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {settings.DASHSCOPE_API_KEY}",
    }

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(DASHSCOPE_CHAT_URL, json=request_body, headers=headers)
        result = resp.json()

        logger.info(f"Recipe recommend response status={resp.status_code}")

        if "code" in result and result.get("code") and result.get("code") != "ok":
            err_code = result.get("code", "")
            err_msg = result.get("message", "Unknown error")
            logger.warning(f"DashScope error: code={err_code}, message={err_msg}")
            return False, "", [], result.get("request_id"), err_msg

        if resp.status_code != 200:
            err_msg = result.get("message", "Unknown error")
            return False, "", [], result.get("request_id"), err_msg

        text_response = ""
        output = result.get("output", {})
        choices = output.get("choices", [])
        for choice in choices:
            msg = choice.get("message", {})
            for item in msg.get("content", []):
                if "text" in item:
                    text_response += item["text"]

        if not text_response:
            logger.warning("DashScope returned empty response")
            return False, "", [], result.get("request_id"), "模型未返回任何内容"

        follow_up_questions = []
        if _check_need_more_info(request):
            import re
            question_pattern = r'[？?]\s*([^\n。！？]{5,50}[？?])'
            matches = re.findall(question_pattern, text_response)
            follow_up_questions = [q.strip() for q in matches[:3]]

        return True, text_response, follow_up_questions, result.get("request_id"), None
