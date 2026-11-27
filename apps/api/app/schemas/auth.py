from pydantic import BaseModel, EmailStr, Field

from app.models.user import UserRole


class RegisterInstitutionRequest(BaseModel):
    institution_name: str = Field(min_length=2, max_length=255)
    admin_full_name: str = Field(min_length=2, max_length=255)
    admin_email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: UserRole
    institution_id: int
    student_code: str | None = None
    is_active: bool

    model_config = {"from_attributes": True}


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
