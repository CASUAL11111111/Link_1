import datetime
from contextvars import ContextVar

from jose import jwt, JWTError
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy import select

from app.core.config import settings
from app.database import get_db

security = HTTPBearer()
current_user_email: ContextVar[str] = ContextVar("current_user_email", default="")


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db=Depends(get_db),
):
    from app.models.user import User

    token = credentials.credentials
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
        )
        email: str | None = payload.get("sub")
        exp: float | None = payload.get("exp")
        if email is None:
            raise HTTPException(status_code=401, detail="无效的认证令牌")
        if exp and datetime.datetime.utcnow().timestamp() > exp:
            raise HTTPException(status_code=401, detail="认证令牌已过期")
    except JWTError:
        raise HTTPException(status_code=401, detail="认证令牌验证失败")

    result = await db.execute(select(User).where(User.email == email))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=401, detail="用户不存在")

    current_user_email.set(email)
    return user


def create_access_token(email: str) -> str:
    expire = datetime.datetime.utcnow() + datetime.timedelta(
        minutes=settings.JWT_EXPIRE_MINUTES
    )
    payload = {"sub": email, "exp": expire, "iat": datetime.datetime.utcnow()}
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
