from pydantic import BaseModel, Field


class CreateKbRequest(BaseModel):
    name: str = Field(min_length=1, max_length=255)
    collection_name: str = Field(min_length=1, max_length=255)
    description: str = Field(default="", max_length=1000)


class KbResponse(BaseModel):
    id: int
    name: str
    collection_name: str
    description: str
    file_count: int
    files: list["KbFileResponse"] = Field(default_factory=list)
    created_at: str
    updated_at: str

    model_config = {"from_attributes": True}


class KbDetailResponse(KbResponse):
    files: list["KbFileResponse"]


class KbFileResponse(BaseModel):
    id: int
    filename: str
    file_size: int
    created_at: str

    model_config = {"from_attributes": True}


class KbSearchRequest(BaseModel):
    collection_name: str
    query: str
    top_k: int = Field(default=5, ge=1, le=20)
