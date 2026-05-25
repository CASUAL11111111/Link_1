from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select

from app.database import get_db
from app.models.user import User
from app.schemas.auth import (
    SendCodeRequest,
    SendCodeResponse,
    RegisterRequest,
    LoginRequest,
    TokenResponse,
    UserResponse,
)
from app.services.email_service import send_verification_email, verify_code, get_latest_code
from app.services.auth_service import hash_password, verify_password
from app.middleware.auth_middleware import create_access_token, get_current_user
from app.core.config import settings

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/send-code", response_model=SendCodeResponse)
async def send_code(body: SendCodeRequest, db=Depends(get_db)):
    if body.purpose == "register":
        result = await db.execute(select(User).where(User.email == body.email))
        if result.scalar_one_or_none():
            raise HTTPException(status_code=400, detail="该邮箱已注册")

    await send_verification_email(body.email, body.purpose)

    if settings.QQ_EMAIL_SENDER and settings.QQ_EMAIL_AUTH_CODE:
        return SendCodeResponse(message="验证码已发送，请检查邮箱")
    else:
        code = await get_latest_code(body.email, body.purpose)
        return SendCodeResponse(message=f"验证码已生成（开发模式，未配置SMTP）: {code}")


@router.post("/register", response_model=TokenResponse)
async def register(body: RegisterRequest, db=Depends(get_db)):
    result = await db.execute(select(User).where(User.email == body.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="该邮箱已注册")

    if not await verify_code(body.email, body.code, "register"):
        raise HTTPException(status_code=400, detail="验证码错误或已过期")

    user = User(
        email=body.email,
        nickname=body.email.split("@")[0],
        hashed_password=hash_password(body.password),
    )
    db.add(user)
    await db.flush()

    token = create_access_token(user.email)
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.post("/login", response_model=TokenResponse)
async def login(body: LoginRequest, db=Depends(get_db)):
    result = await db.execute(select(User).where(User.email == body.email))
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=401, detail="邮箱或密码错误")

    if body.login_type == "password":
        if not body.password:
            raise HTTPException(status_code=400, detail="请输入密码")
        if not verify_password(body.password, user.hashed_password):
            raise HTTPException(status_code=401, detail="邮箱或密码错误")
    elif body.login_type == "code":
        if not body.code:
            raise HTTPException(status_code=400, detail="请输入验证码")
        if not await verify_code(body.email, body.code, "login"):
            raise HTTPException(status_code=401, detail="验证码错误或已过期")

    token = create_access_token(user.email)
    return TokenResponse(
        access_token=token,
        user=UserResponse.model_validate(user),
    )


@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)
