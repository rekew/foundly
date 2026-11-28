# Python Modules
from datetime import datetime

# Validation Modules
from pydantic import BaseModel, ConfigDict, EmailStr, field_validator

# Project Modules
from app.core.passwords import password_problems


class UserCreate(BaseModel):
    email: EmailStr
    password: str

    @field_validator("password")
    @classmethod
    def check_password(cls, value: str) -> str:
        problems = password_problems(value)
        if problems:
            raise ValueError("; ".join(problems))
        return value


class UserRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: EmailStr
    is_active: bool
    created_at: datetime
