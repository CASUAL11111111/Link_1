from pydantic import BaseModel, EmailStr, Field


class SendCodeRequest(BaseModel):
    email: EmailStr
    purpose: str = Field(default="register", pattern="^(register|login|reset_password)$")


class SendCodeResponse(BaseModel):
    message: str


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=100)
    code: str = Field(min_length=4, max_length=10)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str | None = None
    code: str | None = None
    login_type: str = Field(default="password", pattern="^(password|code)$")


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserResponse"


class UserResponse(BaseModel):
    id: int
    email: str
    nickname: str
    avatar: str

    model_config = {"from_attributes": True}


class UpdateNicknameRequest(BaseModel):
    nickname: str = Field(min_length=1, max_length=100)


class UpdateAvatarRequest(BaseModel):
    avatar: str


class ChangePasswordRequest(BaseModel):
    code: str
    new_password: str = Field(min_length=6, max_length=100)
