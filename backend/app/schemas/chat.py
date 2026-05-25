from pydantic import BaseModel, Field


class CreateConversationRequest(BaseModel):
    title: str = Field(default="新对话", max_length=255)


class UpdateConversationRequest(BaseModel):
    title: str = Field(min_length=1, max_length=255)


class ChatStreamRequest(BaseModel):
    conversation_id: int
    message: str
    images: list[str] = Field(default_factory=list)
    model: str = Field(default="qwen3.7-max")
    kb: str = Field(default="")
    web_search_enabled: bool = Field(default=True)


class ConversationResponse(BaseModel):
    id: int
    title: str
    thread_id: str
    created_at: str
    updated_at: str

    model_config = {"from_attributes": True}


class MessageResponse(BaseModel):
    id: int
    conversation_id: int
    role: str
    content: str
    images: str = Field(default="[]")
    tool_calls: str = Field(default="[]")
    created_at: str

    model_config = {"from_attributes": True}


class ConversationDetailResponse(ConversationResponse):
    messages: list[MessageResponse]
