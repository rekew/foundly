# Python Modules
from datetime import date, timedelta

# FastAPI Modules
from fastapi import status

# Project Modules
from tests.test_items import ITEM

TODAY = date.today()
CASE = {
    "title": "Black leather wallet",
    "description": "Lost my wallet with a bus card and my student ID inside.",
    "category": "wallets",
    "location": "Main library",
    "lost_on": (TODAY - timedelta(days=2)).isoformat(),
}
PROOF = "It has my student card with the name Ann Lee inside."


async def _item(client, **overrides):
    res = await client.post("/items", json={**ITEM, **overrides})
    assert res.status_code == status.HTTP_201_CREATED, res.text
    return res.json()


async def _case(client, **overrides):
    res = await client.post("/recovery-cases", json={**CASE, **overrides})
    assert res.status_code == status.HTTP_201_CREATED, res.text
    return res.json()


async def _get_case(client, case_id):
    res = await client.get(f"/recovery-cases/{case_id}")
    assert res.status_code == status.HTTP_200_OK, res.text
    return res.json()


async def test_case_crud_and_privacy(make_client):
    ann = await make_client("ann@example.com")
    bob = await make_client("bob@example.com")
    anon = await make_client()

    assert (
        await anon.post("/recovery-cases", json=CASE)
    ).status_code == status.HTTP_401_UNAUTHORIZED

    case = await _case(ann)
    assert case["status"] == "searching"
    assert case["active_claim"] is None and case["claims"] == []

    assert [c["id"] for c in (await ann.get("/recovery-cases")).json()] == [case["id"]]
    assert (await bob.get("/recovery-cases")).json() == []

    # Other users can't see, change or delete it (404, not 403: it's private).
    url = f"/recovery-cases/{case['id']}"
    assert (await bob.get(url)).status_code == status.HTTP_404_NOT_FOUND
    assert (
        await bob.patch(url, json={"title": "Mine"})
    ).status_code == status.HTTP_404_NOT_FOUND
    assert (await bob.delete(url)).status_code == status.HTTP_404_NOT_FOUND
    assert (await bob.get(f"{url}/matches")).status_code == status.HTTP_404_NOT_FOUND

    res = await ann.patch(url, json={"title": "Brown leather wallet"})
    assert res.status_code == status.HTTP_200_OK, res.text
    assert res.json()["title"] == "Brown leather wallet"
    assert res.json()["updated_at"] >= case["updated_at"]

    assert (await ann.delete(url)).status_code == status.HTTP_204_NO_CONTENT
    assert (await ann.get(url)).status_code == status.HTTP_404_NOT_FOUND


async def test_case_validation(make_client):
    ann = await make_client("ann@example.com")
    future = (TODAY + timedelta(days=1)).isoformat()
    for bad in [
        {"lost_on": future},
        {"category": "spaceship"},
        {"title": "a"},
        {"description": "short"},
    ]:
        res = await ann.post("/recovery-cases", json={**CASE, **bad})
        assert res.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT, (bad, res.text)


async def test_matches_rank_likely_items_first(make_client):
    ann = await make_client("ann@example.com")
    finder = await make_client("finder@example.com")
    case = await _case(ann)

    best = await _item(
        finder,
        title="Black wallet",
        description="Leather wallet with a bus card inside.",
        location="Main library entrance",
        found_on=(TODAY - timedelta(days=1)).isoformat(),
    )
    weaker = await _item(
        finder,
        title="Card holder",
        description="Slim holder, no cards.",
        location="Gym",
        found_on=TODAY.isoformat(),
    )
    # Excluded: wrong category, found long before the loss, or already returned.
    await _item(finder, title="Car keys", category="keys")
    await _item(
        finder,
        title="Old wallet",
        found_on=(TODAY - timedelta(days=30)).isoformat(),
    )
    returned = await _item(finder, title="Returned wallet")
    await finder.patch(f"/items/{returned['id']}", json={"status": "returned"})
    # Excluded: the owner's own found items.
    await _item(ann, title="Wallet I found myself")

    res = await ann.get(f"/recovery-cases/{case['id']}/matches")
    assert res.status_code == status.HTTP_200_OK, res.text
    matches = res.json()
    assert [m["item"]["id"] for m in matches] == [best["id"], weaker["id"]]
    assert matches[0]["score"] > matches[1]["score"]
    reasons = " ".join(matches[0]["reasons"])
    assert "Same category" in reasons
    assert "Found near Main library" in reasons
    assert "Mentions" in reasons and "leather" in reasons
    assert all(0 <= m["score"] <= 100 for m in matches)
    assert not any(m["already_claimed"] for m in matches)


async def test_claim_from_case_then_approval_recovers_it(make_client):
    ann = await make_client("ann@example.com")
    finder = await make_client("finder@example.com")
    item = await _item(finder)
    case = await _case(ann)
    claims_url = f"/recovery-cases/{case['id']}/claims"

    res = await ann.post(claims_url, json={"item_id": item["id"], "message": PROOF})
    assert res.status_code == status.HTTP_201_CREATED, res.text
    claim = res.json()
    assert claim["recovery_case_id"] == case["id"]

    after = await _get_case(ann, case["id"])
    assert after["status"] == "claimed"
    assert after["active_claim"]["item"]["id"] == item["id"]
    assert after["active_claim"]["finder_email"] is None
    matches = (await ann.get(f"/recovery-cases/{case['id']}/matches")).json()
    assert matches[0]["already_claimed"] is True

    # One claim at a time per report.
    other = await _item(finder, title="Another wallet")
    res = await ann.post(claims_url, json={"item_id": other["id"], "message": PROOF})
    assert res.status_code == status.HTTP_409_CONFLICT

    # The finder sees the report alongside the claim.
    item_claims = (await finder.get(f"/items/{item['id']}/claims")).json()
    assert item_claims[0]["recovery_case"] == {
        "id": case["id"],
        "title": CASE["title"],
        "description": CASE["description"],
        "location": CASE["location"],
        "lost_on": CASE["lost_on"],
    }

    approved = await finder.post(f"/claims/{claim['id']}/approve")
    assert approved.status_code == status.HTTP_200_OK, approved.text
    assert approved.json()["recovery_case"]["id"] == case["id"]

    recovered = await _get_case(ann, case["id"])
    assert recovered["status"] == "recovered"
    assert recovered["active_claim"]["status"] == "approved"
    assert recovered["active_claim"]["finder_email"] == "finder@example.com"

    # A recovered report is final.
    url = f"/recovery-cases/{case['id']}"
    assert (
        await ann.patch(url, json={"closed": True})
    ).status_code == status.HTTP_409_CONFLICT
    assert (
        await ann.patch(url, json={"title": "Changed"})
    ).status_code == status.HTTP_409_CONFLICT
    res = await ann.post(claims_url, json={"item_id": other["id"], "message": PROOF})
    assert res.status_code == status.HTTP_409_CONFLICT


async def test_rejection_and_withdrawal_reopen_the_search(make_client):
    ann = await make_client("ann@example.com")
    finder = await make_client("finder@example.com")
    first = await _item(finder, title="First wallet")
    second = await _item(finder, title="Second wallet")
    case = await _case(ann)
    claims_url = f"/recovery-cases/{case['id']}/claims"

    claim = (
        await ann.post(claims_url, json={"item_id": first["id"], "message": PROOF})
    ).json()
    await finder.post(f"/claims/{claim['id']}/reject")
    after = await _get_case(ann, case["id"])
    assert after["status"] == "searching"
    assert after["active_claim"] is None
    assert [c["status"] for c in after["claims"]] == ["rejected"]

    claim = (
        await ann.post(claims_url, json={"item_id": second["id"], "message": PROOF})
    ).json()
    assert (await _get_case(ann, case["id"]))["status"] == "claimed"
    assert (
        await ann.delete(f"/claims/{claim['id']}")
    ).status_code == status.HTTP_204_NO_CONTENT
    assert (await _get_case(ann, case["id"]))["status"] == "searching"


async def test_case_follows_claim_outcomes_from_elsewhere(make_client):
    ann = await make_client("ann@example.com")
    bob = await make_client("bob@example.com")
    finder = await make_client("finder@example.com")

    # Someone else's claim is approved: Ann's pending claim is auto-rejected.
    item = await _item(finder)
    case = await _case(ann)
    await ann.post(
        f"/recovery-cases/{case['id']}/claims",
        json={"item_id": item["id"], "message": PROOF},
    )
    bob_claim = (
        await bob.post(f"/items/{item['id']}/claims", json={"message": PROOF})
    ).json()
    await finder.post(f"/claims/{bob_claim['id']}/approve")
    assert (await _get_case(ann, case["id"]))["status"] == "searching"

    # The finder marks the item returned by hand: pending claims are declined.
    item2 = await _item(finder, title="Another wallet")
    await ann.post(
        f"/recovery-cases/{case['id']}/claims",
        json={"item_id": item2["id"], "message": PROOF},
    )
    await finder.patch(f"/items/{item2['id']}", json={"status": "returned"})
    assert (await _get_case(ann, case["id"]))["status"] == "searching"

    # The finder deletes the item: its claims go with it.
    item3 = await _item(finder, title="Third wallet")
    await ann.post(
        f"/recovery-cases/{case['id']}/claims",
        json={"item_id": item3["id"], "message": PROOF},
    )
    await finder.delete(f"/items/{item3['id']}")
    assert (await _get_case(ann, case["id"]))["status"] == "searching"


async def test_close_and_reopen(make_client):
    ann = await make_client("ann@example.com")
    finder = await make_client("finder@example.com")
    item = await _item(finder)
    case = await _case(ann)
    url = f"/recovery-cases/{case['id']}"

    claim = (
        await ann.post(f"{url}/claims", json={"item_id": item["id"], "message": PROOF})
    ).json()
    assert (
        await ann.patch(url, json={"closed": True})
    ).status_code == status.HTTP_409_CONFLICT
    await ann.delete(f"/claims/{claim['id']}")

    closed = (await ann.patch(url, json={"closed": True})).json()
    assert closed["status"] == "closed" and closed["closed_at"] is not None
    res = await ann.post(
        f"{url}/claims", json={"item_id": item["id"], "message": PROOF}
    )
    assert res.status_code == status.HTTP_409_CONFLICT

    reopened = (await ann.patch(url, json={"closed": False})).json()
    assert reopened["status"] == "searching" and reopened["closed_at"] is None


async def test_claim_rules_still_apply_from_a_case(make_client):
    ann = await make_client("ann@example.com")
    bob = await make_client("bob@example.com")
    finder = await make_client("finder@example.com")
    own = await _item(ann, title="Wallet Ann found")
    item = await _item(finder)
    case = await _case(ann)
    claims_url = f"/recovery-cases/{case['id']}/claims"

    res = await ann.post(claims_url, json={"item_id": own["id"], "message": PROOF})
    assert res.status_code == status.HTTP_409_CONFLICT  # can't claim own item
    res = await ann.post(claims_url, json={"item_id": 9999, "message": PROOF})
    assert res.status_code == status.HTTP_404_NOT_FOUND
    res = await ann.post(claims_url, json={"item_id": item["id"], "message": "short"})
    assert res.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT
    # Bob can't file a claim from Ann's report, via either endpoint.
    res = await bob.post(claims_url, json={"item_id": item["id"], "message": PROOF})
    assert res.status_code == status.HTTP_404_NOT_FOUND
    res = await bob.post(
        f"/items/{item['id']}/claims",
        json={"message": PROOF, "recovery_case_id": case["id"]},
    )
    assert res.status_code == status.HTTP_404_NOT_FOUND
    # Failed attempts left no claim behind.
    assert (await _get_case(ann, case["id"]))["claims"] == []


async def test_claim_from_item_page_can_link_a_case(make_client):
    ann = await make_client("ann@example.com")
    finder = await make_client("finder@example.com")
    item = await _item(finder)
    case = await _case(ann)
    res = await ann.post(
        f"/items/{item['id']}/claims",
        json={"message": PROOF, "recovery_case_id": case["id"]},
    )
    assert res.status_code == status.HTTP_201_CREATED, res.text
    assert (await _get_case(ann, case["id"]))["status"] == "claimed"


async def test_deleting_a_case_keeps_its_claims(make_client):
    ann = await make_client("ann@example.com")
    finder = await make_client("finder@example.com")
    item = await _item(finder)
    case = await _case(ann)
    await ann.post(
        f"/recovery-cases/{case['id']}/claims",
        json={"item_id": item["id"], "message": PROOF},
    )
    assert (
        await ann.delete(f"/recovery-cases/{case['id']}")
    ).status_code == status.HTTP_204_NO_CONTENT

    claims = (await finder.get(f"/items/{item['id']}/claims")).json()
    assert len(claims) == 1
    assert claims[0]["status"] == "pending"
    assert claims[0]["recovery_case_id"] is None
    assert claims[0]["recovery_case"] is None
