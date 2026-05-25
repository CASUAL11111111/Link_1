import logging

import httpx
from langchain_core.tools import tool as langchain_tool

from app.core.config import settings

logger = logging.getLogger(__name__)

DASHSCOPE_CHAT_URL = "https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation"

RECIPE_SYSTEM_PROMPT = """你是一位专业的美食顾问，擅长根据菜谱为用户推荐合适的菜品。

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


@langchain_tool
def recommend_recipe(
    recipe_description: str,
    additional_info: str = "",
) -> str:
    """根据菜谱为用户智能推荐搭配菜品。必须调用此工具的场景：用户上传菜谱图片、用户描述了一道菜、用户要求推荐配菜或搭配菜品、用户询问"吃什么"或"做什么菜"。

    Args:
        recipe_description: 菜谱的文字描述或用户原始消息。如果用户上传了图片，将用户说的话或图片相关描述填入此参数
        additional_info: 用户提到的用餐人数、用餐场景（商业宴请/朋友聚会等）、口味偏好、饮食禁忌等附加信息

    Returns:
        菜品推荐结果。
    """
    logger.info(f"recommend_recipe called, description length={len(recipe_description)}, info={additional_info[:100] if additional_info else 'none'}")

    if not settings.DASHSCOPE_API_KEY:
        return "菜谱推荐服务未配置，请联系管理员。"

    user_prompt_parts = [f"【菜谱描述】\n{recipe_description}"]

    if additional_info:
        user_prompt_parts.append(f"【附加信息】\n{additional_info}")

    user_prompt = "\n\n".join(user_prompt_parts)

    request_body = {
        "model": "qwen-vl-max",
        "input": {
            "messages": [
                {
                    "role": "system",
                    "content": [{"text": RECIPE_SYSTEM_PROMPT}],
                },
                {
                    "role": "user",
                    "content": [{"text": user_prompt}],
                },
            ]
        },
        "parameters": {
            "temperature": 0.7,
            "max_tokens": 2000,
        },
    }

    headers = {
        "Content-Type": "application/json",
        "Authorization": f"Bearer {settings.DASHSCOPE_API_KEY}",
    }

    try:
        resp_json = _sync_call_dashscope(request_body, headers)
    except Exception as e:
        logger.error(f"Recipe recommend error: {e}")
        return f"菜谱推荐失败：{str(e)}"

    logger.info(f"DashScope response code: {resp_json.get('code', 'unknown')}")

    if "code" in resp_json and resp_json.get("code") and resp_json.get("code") != "ok":
        return f"菜谱推荐失败：{resp_json.get('message', '未知错误')}"

    text_response = ""
    output = resp_json.get("output", {})
    choices = output.get("choices", [])
    for choice in choices:
        msg = choice.get("message", {})
        for item in msg.get("content", []):
            if "text" in item:
                text_response += item["text"]

    if not text_response:
        return "菜谱推荐服务暂时不可用，请稍后重试。"

    return text_response


def _sync_call_dashscope(request_body: dict, headers: dict) -> dict:
    with httpx.Client(timeout=60.0) as client:
        resp = client.post(DASHSCOPE_CHAT_URL, json=request_body, headers=headers)
        return resp.json()


def get_recipe_tool() -> list:
    return [recommend_recipe]
