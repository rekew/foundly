# Third-Party Modules
import pytest

# Project Modules
from app.core.config import Settings, normalize_database_url

STRONG_SECRET = "x" * 48


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        (
            "postgres://u:p@host:5432/db",
            "postgresql+asyncpg://u:p@host:5432/db",
        ),
        (
            "postgresql://u:p@dpg-abc-a/foundly",
            "postgresql+asyncpg://u:p@dpg-abc-a/foundly",
        ),
        (
            "postgresql://u:p@ep-x.neon.tech/db?sslmode=require&channel_binding=require",
            "postgresql+asyncpg://u:p@ep-x.neon.tech/db?ssl=require",
        ),
        (
            "postgresql+asyncpg://u:p@localhost/db",
            "postgresql+asyncpg://u:p@localhost/db",
        ),
        ("sqlite+aiosqlite:///:memory:", "sqlite+aiosqlite:///:memory:"),
    ],
)
def test_normalize_database_url(raw: str, expected: str) -> None:
    assert normalize_database_url(raw) == expected


def make(**overrides) -> Settings:
    return Settings(_env_file=None, **overrides)


def test_production_accepts_safe_settings() -> None:
    settings = make(
        environment="production",
        secret_key=STRONG_SECRET,
        cookie_secure=True,
        cors_origins="https://foundly.example/",
    )
    assert settings.cors_origin_list == ["https://foundly.example"]


@pytest.mark.parametrize(
    "overrides",
    [
        {"secret_key": "change-me-in-production-use-a-long-random-value"},
        {"secret_key": "too-short"},
        {"cookie_secure": False},
        {"cors_origins": "*"},
    ],
)
def test_production_rejects_unsafe_settings(overrides: dict) -> None:
    values = {
        "environment": "production",
        "secret_key": STRONG_SECRET,
        "cookie_secure": True,
        **overrides,
    }
    with pytest.raises(ValueError):
        make(**values)


def test_samesite_none_requires_secure() -> None:
    with pytest.raises(ValueError):
        make(cookie_samesite="none", cookie_secure=False)
    assert make(cookie_samesite="None", cookie_secure=True).cookie_samesite == "none"


def test_development_defaults_are_allowed() -> None:
    assert make().cookie_secure is False
