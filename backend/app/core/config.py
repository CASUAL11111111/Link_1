import json
from typing import List

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "Link API"
    APP_VERSION: str = "0.1.0"
    DEBUG: bool = True
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    CORS_ORIGINS: str = '["http://localhost:5173"]'
    DATABASE_URL: str = "sqlite+aiosqlite:///./link.db"

    DASHSCOPE_API_KEY: str = ""
    MILVUS_URI: str = "http://localhost:19530"
    MILVUS_EMBEDDING_MODEL: str = "qwen3-embedding:0.6b"

    JWT_SECRET_KEY: str = "change-me-in-production"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 24

    QQ_EMAIL_SENDER: str = ""
    QQ_EMAIL_AUTH_CODE: str = ""

    AMAP_MCP_URL: str = ""
    AMAP_MCP_AUTH: str = ""
    TRAIN_MCP_URL: str = "https://mcp.api-inference.modelscope.net/188706386b0749/mcp"
    HOTEL_MCP_URL: str = ""
    HOTEL_MCP_AUTH: str = ""
    FLIGHT_MCP_URL: str = ""
    FLIGHT_MCP_AUTH: str = ""
    BAIDU_MALL_MCP_KEY: str = ""
    BAIDU_MALL_CPS_KEY: str = ""
    DIDI_API_KEY: str = ""
    DIDI_MCP_URL: str = ""
    PARCEL_MCP_URL: str = ""
    OLLAMA_API_KEY: str = "7a292a35d2e1410e9b31187acdb5fdfb.OVjlkiZouqt0MVd2bzWjNnCy"
    DASHSCOPE_API_KEY_EMBEDDING: str = ""

    UPLOAD_DIR: str = "./uploads"

    @property
    def cors_origins_list(self) -> List[str]:
        return json.loads(self.CORS_ORIGINS)

    model_config = {
        "env_file": ".env",
        "env_file_encoding": "utf-8",
        "case_sensitive": True,
    }


settings = Settings()

from functools import lru_cache


@lru_cache()
def get_settings() -> "Settings":
    return settings
