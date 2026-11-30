# Python Modules
from collections import Counter
from datetime import date

# FastAPI Modules
from fastapi import status

# Database Modules
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

# Project Modules
from app.models.claim import Claim, ClaimStatus
from app.models.item import Item, ItemCategory, ItemStatus
from app.models.recovery_case import RecoveryCase
from app.models.user import User
from app.seed import DEMO_EMAILS, DEMO_PASSWORD, seed
from app.services.recovery_cases import case_status

TODAY = date(2026, 11, 28)


async def test_seed_creates_realistic_demo_data(session_factory):
    async with session_factory() as db:
        result = await seed(db, count=120, today=TODAY)
        assert result.created
        assert (result.users, result.items) == (len(DEMO_EMAILS), 120)

        items = (await db.execute(select(Item))).scalars().all()
        claims = (await db.execute(select(Claim))).scalars().all()

    assert len(items) == 120
    assert set(Counter(i.category for i in items)) == set(ItemCategory)
    assert min(Counter(i.category for i in items).values()) >= 10
    assert all(i.found_on <= TODAY for i in items)
    assert 0 < sum(i.image_url is not None for i in items) < 120
    assert len({i.location for i in items}) >= 10
    assert len({i.finder_id for i in items}) == len(DEMO_EMAILS)

    by_item: dict[int, list[Claim]] = {}
    for c in claims:
        by_item.setdefault(c.item_id, []).append(c)
    finder_of = {i.id: i.finder_id for i in items}
    for c in claims:
        assert c.claimant_id != finder_of[c.item_id]  # nobody claims their own

    returned = [i for i in items if i.status == ItemStatus.returned]
    assert result.returned == len(returned) > 0
    for item in returned:
        statuses = Counter(c.status for c in by_item[item.id])
        assert statuses[ClaimStatus.approved] == 1
        assert statuses[ClaimStatus.pending] == 0
    for item in items:
        if item.status == ItemStatus.open:
            assert all(
                c.status != ClaimStatus.approved for c in by_item.get(item.id, [])
            )
        per_user = Counter(c.claimant_id for c in by_item.get(item.id, []))
        assert all(n == 1 for n in per_user.values())
    assert any(c.status == ClaimStatus.pending for c in claims)


async def test_seed_is_idempotent_and_reset_recreates(session_factory):
    async with session_factory() as db:
        assert (await seed(db, count=30, today=TODAY)).created
        again = await seed(db, count=30, today=TODAY)
        assert not again.created
        assert await db.scalar(select(func.count(Item.id))) == 30

        reset = await seed(db, count=40, reset=True, today=TODAY)
        assert reset.created
        assert await db.scalar(select(func.count(Item.id))) == 40
        assert await db.scalar(select(func.count(User.id))) == len(DEMO_EMAILS)


async def test_seed_is_deterministic(session_factory):
    async with session_factory() as db:
        await seed(db, count=25, today=TODAY)
        first = (await db.execute(select(Item.title).order_by(Item.id))).scalars().all()
        await seed(db, count=25, reset=True, today=TODAY)
        second = (
            (await db.execute(select(Item.title).order_by(Item.id))).scalars().all()
        )
    assert first == second


async def test_seed_reset_keeps_real_users(session_factory, make_client):
    real = await make_client("real@example.com")
    await real.post(
        "/items",
        json={
            "title": "Real wallet",
            "description": "Not demo data, must survive a reset.",
            "category": "wallets",
            "location": "Library",
            "found_on": TODAY.isoformat(),
        },
    )
    async with session_factory() as db:
        await seed(db, count=10, today=TODAY)
        await seed(db, count=10, reset=True, today=TODAY)
        titles = (await db.execute(select(Item.title))).scalars().all()
    assert "Real wallet" in titles
    assert len(titles) == 11


async def test_seeded_data_works_through_the_api(session_factory, make_client):
    async with session_factory() as db:
        await seed(db, count=120)
    anon = await make_client()

    page = (await anon.get("/items", params={"status": "returned"})).json()
    assert page["total"] > 0
    keys = (await anon.get("/items", params={"category": "keys", "limit": 50})).json()
    assert keys["total"] >= 10
    assert all(i["category"] == "keys" for i in keys["items"])
    photo = (await anon.get("/items", params={"has_image": "true"})).json()
    assert 0 < photo["total"] < 120

    demo = await make_client()
    res = await demo.post(
        "/auth/login", data={"username": DEMO_EMAILS[0], "password": DEMO_PASSWORD}
    )
    assert res.status_code == status.HTTP_200_OK, res.text
    mine = (await demo.get("/items/mine")).json()
    assert mine["total"] > 0


async def test_seed_creates_lost_reports_in_every_state(session_factory):
    async with session_factory() as db:
        result = await seed(db, count=120, today=TODAY)
        cases = (
            (
                await db.execute(
                    select(RecoveryCase).options(selectinload(RecoveryCase.claims))
                )
            )
            .scalars()
            .all()
        )
        claims = (await db.execute(select(Claim))).scalars().all()
        owners = {u.id: u for u in (await db.execute(select(User))).scalars().all()}

    assert result.cases == len(cases) > 0
    states = Counter(case_status(c).value for c in cases)
    assert set(states) == {"searching", "claimed", "recovered", "closed"}
    assert all(c.lost_on <= TODAY for c in cases)
    # Linked claims belong to the report's owner, and a report has at most one
    # active claim.
    for case in cases:
        assert all(cl.claimant_id == case.owner_id for cl in case.claims)
        active = [cl for cl in case.claims if cl.status != ClaimStatus.rejected]
        assert len(active) <= 1
    assert any(cl.recovery_case_id is None for cl in claims)
    assert {c.owner_id for c in cases} == set(owners)


async def test_seed_creates_saved_items_and_preferences(session_factory):
    # Project Modules
    from app.models.saved_item import SavedItem
    from app.models.user_preferences import UserPreferences

    async with session_factory() as db:
        result = await seed(db, count=60, today=TODAY)
        saved = (await db.execute(select(SavedItem))).scalars().all()
        items = {i.id: i for i in (await db.execute(select(Item))).scalars().all()}
        prefs = (await db.execute(select(UserPreferences))).scalars().all()
        await seed(db, count=60, reset=True, today=TODAY)
        assert await db.scalar(select(func.count(SavedItem.id))) == len(saved)

    assert result.saved == len(saved) == 3 * len(DEMO_EMAILS)
    assert all(items[s.item_id].finder_id != s.user_id for s in saved)
    assert len(prefs) == 1
