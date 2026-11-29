# Python Modules
from functools import lru_cache
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

# Validation Modules
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEFAULT_SECRET_KEY = "change-me-in-production-use-a-long-random-value"
MIN_PRODUCTION_SECRET_LENGTH = 32

# libpq options that hosted databases put in their URLs but asyncpg rejects.
_UNSUPPORTED_QUERY_KEYS = {"channel_binding"}


def normalize_database_url(url: str) -> str:
    """Accept the plain `postgres://` / `postgresql://` URLs that hosting
    providers (Render, Neon, Supabase) hand out and turn them into the async
    driver URL SQLAlchemy needs. `sslmode=` becomes asyncpg's `ssl=`."""
    parts = urlsplit(url.strip())
    if parts.scheme in ("postgres", "postgresql"):
        parts = parts._replace(scheme="postgresql+asyncpg")
    if parts.scheme != "postgresql+asyncpg":
        return url.strip()

    query = []
    for key, value in parse_qsl(parts.query, keep_blank_values=True):
        if key in _UNSUPPORTED_QUERY_KEYS:
            continue
        query.append(("ssl" if key == "sslmode" else key, value))
    return urlunsplit(parts._replace(query=urlencode(query)))


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Foundly"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    database_url: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/foundly"
    secret_key: str = DEFAULT_SECRET_KEY
    # Session length. Sessions renew themselves while in use (see /auth/me).
    access_token_expire_minutes: int = 60 * 24 * 7
    cors_origins: str = "http://localhost:5173"

    cookie_name: str = "foundly_access_token"
    cookie_secure: bool = False
    cookie_samesite: str = "lax"

    @field_validator("database_url")
    @classmethod
    def _use_async_driver(cls, value: str) -> str:
        return normalize_database_url(value)

    @field_validator("cookie_samesite")
    @classmethod
    def _check_samesite(cls, value: str) -> str:
        value = value.strip().lower()
        if value not in ("lax", "strict", "none"):
            raise ValueError("COOKIE_SAMESITE must be lax, strict or none")
        return value

    @model_validator(mode="after")
    def _check_production_safety(self) -> "Settings":
        if self.cookie_samesite == "none" and not self.cookie_secure:
            raise ValueError("COOKIE_SAMESITE=none requires COOKIE_SECURE=true")
        if not self.is_production:
            return self
        if (
            self.secret_key == DEFAULT_SECRET_KEY
            or len(self.secret_key) < MIN_PRODUCTION_SECRET_LENGTH
        ):
            raise ValueError(
                "SECRET_KEY must be a random value of at least "
                f"{MIN_PRODUCTION_SECRET_LENGTH} characters in production"
            )
        if not self.cookie_secure:
            raise ValueError("COOKIE_SECURE must be true in production")
        if any(origin == "*" for origin in self.cors_origin_list):
            raise ValueError("CORS_ORIGINS cannot be * when cookies are used")
        return self

    @property
    def is_production(self) -> bool:
        return self.environment.strip().lower() == "production"

    @property
    def cors_origin_list(self) -> list[str]:
        return [
            origin.strip().rstrip("/")
            for origin in self.cors_origins.split(",")
            if origin.strip()
        ]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
