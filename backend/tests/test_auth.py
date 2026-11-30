# Python Modules
import time
from datetime import datetime, timedelta, timezone

# FastAPI Modules
from fastapi import status

# Third-Party Modules
import jwt
import pytest

# Project Modules
from app.core.config import settings
from app.core.security import ALGORITHM, create_access_token

GOOD = "password-123"


async def _register(client, email="ann@example.com", password=GOOD):
    return await client.post(
        "/auth/register", json={"email": email, "password": password}
    )


async def _login(client, email="ann@example.com", password=GOOD):
    return await client.post(
        "/auth/login", data={"username": email, "password": password}
    )


def _session_cookie(response):
    """The Set-Cookie header for the session cookie, or None."""
    for header in response.headers.get_list("set-cookie"):
        if header.startswith(f"{settings.cookie_name}="):
            return header
    return None


# --- Signup validation --------------------------------------------------------


@pytest.mark.parametrize(
    ("password", "problem"),
    [
        ("pass-1", "at least 8 characters"),
        ("password-only", "at least one number"),
        ("password123", "at least one special character"),
        ("12345678", "at least one special character"),
        ("x" * 120 + "-1234567890", "at most 128 characters"),
    ],
)
async def test_signup_enforces_password_rules(make_client, password, problem):
    client = await make_client()
    res = await _register(client, password=password)
    assert res.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT, res.text
    messages = " ".join(e["msg"] for e in res.json()["detail"])
    assert problem in messages


async def test_signup_reports_every_broken_rule_at_once(make_client):
    client = await make_client()
    res = await _register(client, password="short")
    messages = " ".join(e["msg"] for e in res.json()["detail"])
    for problem in ["at least 8 characters", "one number", "one special character"]:
        assert problem in messages


@pytest.mark.parametrize(
    "password", [GOOD, "Tr0ub4dor&3", "correct horse 9!", "ÄÖÜäöü1€"]
)
async def test_signup_accepts_valid_passwords(make_client, password):
    client = await make_client()
    assert (
        await _register(client, password=password)
    ).status_code == status.HTTP_201_CREATED


@pytest.mark.parametrize(
    "email", ["", "ann", "ann@", "@example.com", "ann@example", "a b@example.com"]
)
async def test_signup_validates_email(make_client, email):
    client = await make_client()
    assert (
        await _register(client, email=email)
    ).status_code == status.HTTP_422_UNPROCESSABLE_CONTENT


async def test_signup_normalises_email_and_rejects_duplicates(make_client):
    client = await make_client()
    res = await _register(client, email="Ann@Example.com")
    assert res.status_code == status.HTTP_201_CREATED
    assert res.json()["email"] == "ann@example.com"
    assert "password" not in res.text and "hashed" not in res.text

    dup = await _register(client, email="ANN@example.com")
    assert dup.status_code == status.HTTP_409_CONFLICT
    assert "already exists" in dup.json()["detail"]


# --- Login / logout -----------------------------------------------------------


async def test_login_logout_flow(make_client):
    client = await make_client()
    await _register(client)

    assert (
        await client.get("/auth/me")
    ).status_code == status.HTTP_401_UNAUTHORIZED  # signup doesn't log in

    for email, password in [
        ("ann@example.com", "wrong-pass-1"),
        ("bob@example.com", GOOD),
    ]:
        bad = await _login(client, email, password)
        assert bad.status_code == status.HTTP_401_UNAUTHORIZED
        # Same message for unknown email and wrong password: no account probing.
        assert bad.json()["detail"] == "Incorrect email or password"
        assert _session_cookie(bad) is None

    ok = await _login(client, "ANN@example.com")  # email is case-insensitive
    assert ok.status_code == status.HTTP_200_OK
    cookie = _session_cookie(ok)
    assert "HttpOnly" in cookie
    assert f"Max-Age={settings.access_token_expire_minutes * 60}" in cookie
    assert (await client.get("/auth/me")).json()["email"] == "ann@example.com"

    out = await client.post("/auth/logout")
    assert out.status_code == status.HTTP_204_NO_CONTENT
    assert "Max-Age=0" in _session_cookie(out)
    # The client drops the cookie on its own; nothing cleared by hand.
    assert (await client.get("/auth/me")).status_code == status.HTTP_401_UNAUTHORIZED
    assert (await client.get("/me/profile")).status_code == status.HTTP_401_UNAUTHORIZED


# --- Persistent sessions ------------------------------------------------------


async def test_session_persists_across_new_connections(make_client):
    client = await make_client()
    await _register(client)
    await _login(client)
    token = client.cookies.get(settings.cookie_name)

    # A "browser restart": a brand new client that only has the stored cookie.
    restarted = await make_client()
    restarted.cookies.set(settings.cookie_name, token)
    assert (await restarted.get("/auth/me")).json()["email"] == "ann@example.com"
    assert (await restarted.get("/me/profile")).status_code == status.HTTP_200_OK


def _token(user_id, issued_ago, lifetime=None):
    lifetime = lifetime or timedelta(minutes=settings.access_token_expire_minutes)
    issued = datetime.now(timezone.utc) - issued_ago
    payload = {"sub": str(user_id), "iat": issued, "exp": issued + lifetime}
    return jwt.encode(payload, settings.secret_key, algorithm=ALGORITHM)


async def test_active_sessions_are_renewed(make_client):
    client = await make_client()
    user = (await _register(client)).json()
    half = timedelta(minutes=settings.access_token_expire_minutes / 2)

    # Fresh session: no renewal needed.
    client.cookies.set(settings.cookie_name, create_access_token(str(user["id"])))
    assert _session_cookie(await client.get("/auth/me")) is None

    # Past half its life: /auth/me issues a fresh cookie with a new expiry.
    old = _token(user["id"], issued_ago=half + timedelta(minutes=1))
    client.cookies.set(settings.cookie_name, old)
    res = await client.get("/auth/me")
    assert res.status_code == status.HTTP_200_OK
    header = _session_cookie(res)
    assert header is not None
    renewed = header.split(";")[0].split("=", 1)[1]
    assert renewed != old
    claims = jwt.decode(renewed, settings.secret_key, algorithms=[ALGORITHM])
    assert claims["exp"] - time.time() > settings.access_token_expire_minutes * 60 - 60


async def test_expired_tampered_and_orphaned_sessions_are_rejected(make_client):
    client = await make_client()
    user = (await _register(client)).json()
    lifetime = timedelta(minutes=settings.access_token_expire_minutes)

    expired = _token(user["id"], issued_ago=lifetime + timedelta(minutes=1))
    forged = jwt.encode(
        {"sub": str(user["id"])},
        "a-different-secret-that-is-long-enough-1",
        algorithm=ALGORITHM,
    )
    good = create_access_token(str(user["id"]))
    tampered = good[:-4] + ("AAAA" if not good.endswith("AAAA") else "BBBB")
    unknown_user = create_access_token("99999")
    garbage = "not-a-jwt"

    for token in [expired, forged, tampered, unknown_user, garbage]:
        client.cookies.set(settings.cookie_name, token)
        assert (
            await client.get("/auth/me")
        ).status_code == status.HTTP_401_UNAUTHORIZED, token


# --- Protected endpoints ------------------------------------------------------


@pytest.mark.parametrize(
    ("method", "path"),
    [
        ("GET", "/auth/me"),
        ("POST", "/items"),
        ("GET", "/items/mine"),
        ("PATCH", "/items/1"),
        ("DELETE", "/items/1"),
        ("GET", "/items/1/claims"),
        ("POST", "/items/1/claims"),
        ("GET", "/claims/mine"),
        ("POST", "/claims/1/approve"),
        ("DELETE", "/claims/1"),
        ("GET", "/recovery-cases"),
        ("POST", "/recovery-cases"),
        ("GET", "/me/profile"),
        ("GET", "/me/saved-items"),
    ],
)
async def test_protected_endpoints_require_a_session(make_client, method, path):
    anon = await make_client()
    res = await anon.request(method, path, json={})
    assert res.status_code == status.HTTP_401_UNAUTHORIZED, (method, path, res.text)


async def test_public_endpoints_stay_public(make_client):
    anon = await make_client()
    assert (await anon.get("/items")).status_code == status.HTTP_200_OK
    assert (await anon.get("/health")).status_code == status.HTTP_200_OK
