# Python Modules
from datetime import date, timedelta

# FastAPI Modules
from fastapi import status

# Project Modules
from app.services.profile import _last_months
from tests.test_items import ITEM
from tests.test_recovery_cases import CASE, PROOF


async def _item(client, **overrides):
    res = await client.post("/items", json={**ITEM, **overrides})
    assert res.status_code == status.HTTP_201_CREATED, res.text
    return res.json()


async def _claim(client, item_id):
    res = await client.post(f"/items/{item_id}/claims", json={"message": PROOF})
    assert res.status_code == status.HTTP_201_CREATED, res.text
    return res.json()


def test_last_months_wraps_the_year() -> None:
    assert _last_months(date(2026, 2, 14), 4) == [
        "2025-11",
        "2025-12",
        "2026-01",
        "2026-02",
    ]


async def test_dashboard_requires_auth(make_client):
    anon = await make_client()
    assert (await anon.get("/me/dashboard")).status_code == status.HTTP_401_UNAUTHORIZED


async def test_dashboard_empty(make_client):
    ann = await make_client("ann@example.com")
    res = await ann.get("/me/dashboard")
    assert res.status_code == status.HTTP_200_OK, res.text
    body = res.json()
    assert body["stats"] == {
        "items_found": 0,
        "items_open": 0,
        "items_returned": 0,
        "return_rate": None,
        "claims_to_review": 0,
        "claims_sent": 0,
        "claims_pending": 0,
        "claims_approved": 0,
        "active_reports": 0,
    }
    assert body["found_by_category"] == []
    assert len(body["found_by_month"]) == 6
    assert all(m["count"] == 0 for m in body["found_by_month"])
    assert body["my_claims_by_status"] == [
        {"status": "pending", "count": 0},
        {"status": "approved", "count": 0},
        {"status": "rejected", "count": 0},
    ]
    assert body["to_review"] == []


async def test_dashboard_counts_real_activity(make_client):
    today = date.today()
    finder = await make_client("finder@example.com")
    ann = await make_client("ann@example.com")
    bob = await make_client("bob@example.com")

    wallet = await _item(finder)
    await _item(finder, found_on=(today - timedelta(days=62)).isoformat())
    old_keys = await _item(
        finder,
        title="Silver key ring",
        category="keys",
        found_on=(today - timedelta(days=250)).isoformat(),
    )

    ann_claim = await _claim(ann, wallet["id"])
    await _claim(bob, wallet["id"])
    await _claim(bob, old_keys["id"])
    approve = await finder.post(f"/claims/{ann_claim['id']}/approve")
    assert approve.status_code == status.HTTP_200_OK, approve.text
    assert (
        await ann.post("/recovery-cases", json=CASE)
    ).status_code == status.HTTP_201_CREATED

    body = (await finder.get("/me/dashboard")).json()
    stats = body["stats"]
    assert stats["items_found"] == 3
    assert stats["items_returned"] == 1
    assert stats["items_open"] == 2
    assert abs(stats["return_rate"] - 1 / 3) < 1e-9
    # Bob's claim on the wallet was declined when Ann's was approved.
    assert stats["claims_to_review"] == 1
    assert body["to_review"][0]["item_id"] == old_keys["id"]
    assert body["to_review"][0]["pending_claims"] == 1
    assert body["found_by_category"] == [
        {"category": "wallets", "open": 1, "returned": 1, "total": 2},
        {"category": "keys", "open": 1, "returned": 0, "total": 1},
    ]
    months = {m["month"]: m["count"] for m in body["found_by_month"]}
    assert list(months) == _last_months(today, 6)
    assert months[today.strftime("%Y-%m")] >= 1
    assert sum(months.values()) == 2  # the 250-day-old item is outside the window

    bob_stats = (await bob.get("/me/dashboard")).json()
    assert bob_stats["stats"]["claims_sent"] == 2
    assert bob_stats["stats"]["claims_pending"] == 1
    assert {s["status"]: s["count"] for s in bob_stats["my_claims_by_status"]} == {
        "pending": 1,
        "approved": 0,
        "rejected": 1,
    }

    ann_stats = (await ann.get("/me/dashboard")).json()["stats"]
    assert ann_stats["claims_approved"] == 1
    assert ann_stats["active_reports"] == 1


async def test_my_items_filters(make_client):
    finder = await make_client("finder@example.com")
    ann = await make_client("ann@example.com")
    wallet = await _item(finder)
    await _item(finder, title="Silver key ring", category="keys")
    claim = await _claim(ann, wallet["id"])
    assert (
        await finder.post(f"/claims/{claim['id']}/approve")
    ).status_code == status.HTTP_200_OK

    keys = (await finder.get("/items/mine", params={"category": "keys"})).json()
    assert [i["title"] for i in keys["items"]] == ["Silver key ring"]
    returned = (await finder.get("/items/mine", params={"status": "returned"})).json()
    assert [i["id"] for i in returned["items"]] == [wallet["id"]]
    assert returned["total"] == 1
    bad = await finder.get("/items/mine", params={"category": "boats"})
    assert bad.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT
