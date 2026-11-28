# Python Modules
import time
from typing import Annotated, Optional

# FastAPI Modules
from fastapi import APIRouter, Cookie, Depends, HTTPException, Response, status
from fastapi.security import OAuth2PasswordRequestForm

# Database Modules
from sqlalchemy.ext.asyncio import AsyncSession

# Project Modules
from app.core.config import settings
from app.core.security import create_access_token, decode_access_token
from app.database.session import get_db
from app.dependencies.auth import get_current_user
from app.models.user import User
from app.schemas.user import UserCreate, UserRead
from app.services import auth as auth_service

router = APIRouter(prefix="/auth", tags=["auth"])

COOKIE_PATH = "/"


def set_session_cookie(response: Response, user: User) -> None:
    """Start (or renew) a session: a signed token in an httpOnly cookie that
    lasts as long as the token, so it survives reloads and browser restarts."""
    response.set_cookie(
        key=settings.cookie_name,
        value=create_access_token(str(user.id)),
        max_age=settings.access_token_expire_minutes * 60,
        path=COOKIE_PATH,
        secure=settings.cookie_secure,
        httponly=True,
        samesite=settings.cookie_samesite,
    )


def should_renew(token: Optional[str]) -> bool:
    """Renew once over half the session length has passed, so an active user
    is never logged out mid-use while an idle one still expires."""
    payload = decode_access_token(token) if token else None
    if not payload or "iat" not in payload:
        return False
    age = time.time() - payload["iat"]
    return age > settings.access_token_expire_minutes * 60 / 2


@router.post(
    "/register",
    response_model=UserRead,
    status_code=status.HTTP_201_CREATED,
)
async def register(
    payload: UserCreate,
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    try:
        return await auth_service.create_user(db, payload)
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc


@router.post("/login", response_model=UserRead)
async def login(
    response: Response,
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> User:
    user = await auth_service.authenticate_user(
        db, form_data.username, form_data.password
    )
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Cookie"},
        )

    set_session_cookie(response, user)
    return user


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(response: Response) -> None:
    response.delete_cookie(
        key=settings.cookie_name,
        path=COOKIE_PATH,
        secure=settings.cookie_secure,
        httponly=True,
        samesite=settings.cookie_samesite,
    )


@router.get("/me", response_model=UserRead)
async def me(
    response: Response,
    current_user: Annotated[User, Depends(get_current_user)],
    access_token: Annotated[Optional[str], Cookie(alias=settings.cookie_name)] = None,
) -> User:
    """The signed-in user. The app calls this on every load, which is also
    where an ageing session gets renewed."""
    if should_renew(access_token):
        set_session_cookie(response, current_user)
    return current_user
