# FastAPI Modules
from fastapi import status

# Project Modules
from tests.test_items import ITEM
from tests.test_recovery_cases import CASE, PROOF

ME_ENDPOINTS = [
    ("GET", "/me/profile"),
    ("GET", "/me/preferences"),
    ("PATCH", "/me/preferences"),
    ("GET", "/me/saved-items"),
    ("PUT", "/me/saved-items/1"),
    ("DELETE", "/me/saved-items/1"),
]


async def _item(client, **overrides):
    res = await client.post("/items", json={**ITEM, **overrides})
    assert res.status_code == status.HTTP_201_CREATED, res.text
    return res.json()


async def _relogin(client, email, password="password-123"):
    """Log out, check the session is really gone, then log back in."""
    assert (await client.post("/auth/logout")).status_code == status.HTTP_204_NO_CONTENT
    assert (await client.get("/me/profile")).status_code == status.HTTP_401_UNAUTHORIZED
    res = await client.post(
        "/auth/login", data={"username": email, "password": password}
    )
    assert res.status_code == status.HTTP_200_OK, res.text


async def test_me_endpoints_require_auth(make_client):
    anon = await make_client()
    for method, path in ME_ENDPOINTS:
        res = await anon.request(method, path, json={})
        assert res.status_code == status.HTTP_401_UNAUTHORIZED, (
            method,
            path,
            res.status_code,
        )


async def test_preferences_default_update_and_validate(make_client):
    ann = await make_client("ann@example.com")
    prefs = (await ann.get("/me/preferences")).json()
    assert prefs == {
        "page_size": 12,
        "card_density": "comfortable",
        "updated_at": None,
    }

    res = await ann.patch("/me/preferences", json={"page_size": 48})
    assert res.status_code == status.HTTP_200_OK, res.text
    assert res.json()["page_size"] == 48
    assert res.json()["card_density"] == "comfortable"
    assert res.json()["updated_at"] is not None

    res = await ann.patch("/me/preferences", json={"card_density": "compact"})
    assert res.json()["page_size"] == 48  # partial update keeps other fields
    assert res.json()["card_density"] == "compact"

    for bad in [{"page_size": 13}, {"page_size": "lots"}, {"card_density": "tiny"}]:
        res = await ann.patch("/me/preferences", json=bad)
        assert res.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT, (bad, res.text)
    assert (await ann.get("/me/preferences")).json()["page_size"] == 48


async def test_saved_items_crud(make_client):
    finder = await make_client("finder@example.com")
    ann = await make_client("ann@example.com")
    item = await _item(finder)
    url = f"/me/saved-items/{item['id']}"

    res = await ann.put(url)
    assert res.status_code == status.HTTP_201_CREATED, res.text  # body is optional
    assert res.json()["note"] == ""
    assert res.json()["item"]["id"] == item["id"]

    res = await ann.put(url, json={"note": "  Looks like mine, check the zip  "})
    assert res.status_code == status.HTTP_200_OK, (
        res.text
    )  # already saved: updates the note
    assert res.json()["note"] == "Looks like mine, check the zip"

    saved = (await ann.get("/me/saved-items")).json()
    assert [(s["item"]["id"], s["note"]) for s in saved] == [
        (item["id"], "Looks like mine, check the zip")
    ]

    assert (
        await ann.put(url, json={"note": "x" * 501})
    ).status_code == status.HTTP_422_UNPROCESSABLE_CONTENT
    assert (
        await ann.put("/me/saved-items/9999")
    ).status_code == status.HTTP_404_NOT_FOUND

    assert (await ann.delete(url)).status_code == status.HTTP_204_NO_CONTENT
    assert (await ann.delete(url)).status_code == status.HTTP_404_NOT_FOUND
    assert (await ann.get("/me/saved-items")).json() == []


async def test_data_persists_after_logout_and_login(make_client):
    finder = await make_client("finder@example.com")
    ann = await make_client("ann@example.com")
    first = await _item(finder, title="Blue umbrella")
    second = await _item(finder, title="Black wallet")

    await ann.patch(
        "/me/preferences", json={"page_size": 24, "card_density": "compact"}
    )
    await ann.put(f"/me/saved-items/{first['id']}", json={"note": "Ask at the desk"})
    await ann.put(f"/me/saved-items/{second['id']}")

    await _relogin(ann, "ann@example.com")

    prefs = (await ann.get("/me/preferences")).json()
    assert (prefs["page_size"], prefs["card_density"]) == (24, "compact")
    saved = (await ann.get("/me/saved-items")).json()
    assert {s["item"]["id"]: s["note"] for s in saved} == {
        first["id"]: "Ask at the desk",
        second["id"]: "",
    }

    # A brand new session (another device) sees the same data.
    other_device = await make_client()
    res = await other_device.post(
        "/auth/login", data={"username": "ann@example.com", "password": "password-123"}
    )
    assert res.status_code == status.HTTP_200_OK
    assert (await other_device.get("/me/preferences")).json()["page_size"] == 24
    assert len((await other_device.get("/me/saved-items")).json()) == 2


async def test_users_cannot_see_or_change_each_others_data(make_client):
    finder = await make_client("finder@example.com")
    ann = await make_client("ann@example.com")
    bob = await make_client("bob@example.com")
    item = await _item(finder)
    url = f"/me/saved-items/{item['id']}"

    await ann.put(url, json={"note": "Ann's private note"})
    await ann.patch("/me/preferences", json={"page_size": 48})

    # Bob sees none of Ann's data.
    assert (await bob.get("/me/saved-items")).json() == []
    assert (await bob.get("/me/preferences")).json()["page_size"] == 12
    assert (await bob.get("/me/profile")).json()["stats"]["saved_items"] == 0

    # Bob's actions only ever touch Bob's rows.
    assert (await bob.delete(url)).status_code == status.HTTP_404_NOT_FOUND
    await bob.put(url, json={"note": "Bob's note"})
    await bob.patch("/me/preferences", json={"page_size": 24})

    ann_saved = (await ann.get("/me/saved-items")).json()
    assert [s["note"] for s in ann_saved] == ["Ann's private note"]
    assert (await ann.get("/me/preferences")).json()["page_size"] == 48
    bob_saved = (await bob.get("/me/saved-items")).json()
    assert [s["note"] for s in bob_saved] == ["Bob's note"]

    # There is no way to address another user: user ids in the request are
    # ignored, and the profile is always the caller's.
    profile = (await bob.get("/me/profile", params={"user_id": 1})).json()
    assert profile["email"] == "bob@example.com"
    assert (
        await bob.get("/users/1/saved-items")
    ).status_code == status.HTTP_404_NOT_FOUND


async def test_saved_item_goes_when_the_item_is_deleted(make_client):
    finder = await make_client("finder@example.com")
    ann = await make_client("ann@example.com")
    item = await _item(finder)
    await ann.put(f"/me/saved-items/{item['id']}")
    await finder.delete(f"/items/{item['id']}")
    assert (await ann.get("/me/saved-items")).json() == []


async def test_profile_stats(make_client):
    ann = await make_client("ann@example.com")
    finder = await make_client("finder@example.com")

    mine = await _item(ann, title="Found by Ann")
    returned = await _item(ann, title="Returned by Ann")
    await ann.patch(f"/items/{returned['id']}", json={"status": "returned"})

    a = await _item(finder, title="Wallet A")
    b = await _item(finder, title="Wallet B")
    claim_a = (
        await ann.post(f"/items/{a['id']}/claims", json={"message": PROOF})
    ).json()
    await ann.post(f"/items/{b['id']}/claims", json={"message": PROOF})
    await finder.post(f"/claims/{claim_a['id']}/approve")

    await ann.post("/recovery-cases", json=CASE)
    closed = (await ann.post("/recovery-cases", json=CASE)).json()
    await ann.patch(f"/recovery-cases/{closed['id']}", json={"closed": True})

    await ann.put(f"/me/saved-items/{b['id']}")
    await ann.put(f"/me/saved-items/{mine['id']}")

    profile = (await ann.get("/me/profile")).json()
    assert profile["email"] == "ann@example.com"
    assert profile["member_since"]
    assert profile["stats"] == {
        "items_found": 2,
        "items_returned": 1,
        "claims_sent": 2,
        "claims_pending": 1,
        "claims_approved": 1,
        "reports_searching": 1,
        "reports_claimed": 0,
        "reports_recovered": 0,
        "reports_closed": 1,
        "saved_items": 2,
    }
