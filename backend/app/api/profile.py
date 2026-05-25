from fastapi import APIRouter, Depends, HTTPException

from app.database import get_db
from app.middleware.auth_middleware import get_current_user
from app.models.user import User
from app.schemas.auth import (
    UserResponse,
    UpdateNicknameRequest,
    UpdateAvatarRequest,
    ChangePasswordRequest,
    SendCodeResponse,
)
from app.services.auth_service import hash_password
from app.services.email_service import send_verification_email, verify_code

router = APIRouter(prefix="/profile", tags=["profile"])


@router.get("", response_model=UserResponse)
async def get_profile(current_user: User = Depends(get_current_user)):
    return UserResponse.model_validate(current_user)


@router.patch("/nickname", response_model=UserResponse)
async def update_nickname(
    body: UpdateNicknameRequest,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    current_user.nickname = body.nickname
    await db.flush()
    await db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.patch("/avatar", response_model=UserResponse)
async def update_avatar(
    body: UpdateAvatarRequest,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    current_user.avatar = body.avatar
    await db.flush()
    await db.refresh(current_user)
    return UserResponse.model_validate(current_user)


@router.post("/password/send-code", response_model=SendCodeResponse)
async def send_reset_password_code(
    current_user: User = Depends(get_current_user),
):
    await send_verification_email(current_user.email, "reset_password")
    return SendCodeResponse(message="验证码已发送")


@router.post("/password")
async def change_password(
    body: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db=Depends(get_db),
):
    if not await verify_code(current_user.email, body.code, "reset_password"):
        raise HTTPException(status_code=400, detail="验证码错误或已过期")

    current_user.hashed_password = hash_password(body.new_password)
    await db.flush()
    return {"message": "密码修改成功"}
