"""Authentication schemas for request validation and response serialization."""
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, EmailStr, Field, ConfigDict


class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6, description="Minimum 6 characters")
    full_name: Optional[str] = Field(None, max_length=100)
    otp_code: Optional[str] = Field(None, min_length=6, max_length=6, description="6-digit Gmail OTP code")


class SendOTPRequest(BaseModel):
    email: EmailStr


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=10, description="Google Identity Services ID token")


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    public_user_id: Optional[str] = None
    email: str
    full_name: Optional[str] = None
    is_active: bool
    plan_tier: Optional[str] = "TRIAL"
    plan_days_left: Optional[int] = 7
    created_at: datetime


class PlanUpdateRequest(BaseModel):
    plan_tier: str = Field(..., description="TRIAL or PRO")
    days: int = Field(30, ge=1, le=3650)


class SupportAccessEnterRequest(BaseModel):
    code: str = Field(..., min_length=4, max_length=20)


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class TokenData(BaseModel):
    email: Optional[str] = None
    user_id: Optional[int] = None
