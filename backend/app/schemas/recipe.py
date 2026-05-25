from pydantic import BaseModel, Field
from typing import List, Optional


class RecipeRecommendRequest(BaseModel):
    images: List[str] = Field(default_factory=list, description="菜谱图片的 Base64 列表，支持 1-3 张")
    text_description: str = Field(default="", description="菜谱的文字描述或补充信息")
    diners_count: int = Field(default=0, description="用餐人数，0 表示未指定")
    dining_scene: str = Field(default="", description="用餐场景，如：商业宴请、朋友聚会、家庭聚餐、情侣约会等")
    taste_preference: str = Field(default="", description="口味偏好，如：清淡、麻辣、酸甜、重口味等")
    dietary_restrictions: str = Field(default="", description="饮食禁忌或特殊要求，如：素食、无麸质、低脂等")
    additional_info: str = Field(default="", description="其他补充信息")


class RecipeRecommendResponse(BaseModel):
    success: bool
    need_more_info: bool = Field(default=False, description="是否需要用户提供更多信息")
    follow_up_questions: List[str] = Field(default_factory=list, description="当 need_more_info 为 True 时，向用户提出的追问")
    recommendations: str = Field(default="", description="菜品推荐结果")
    request_id: Optional[str] = None
    error: Optional[str] = None
