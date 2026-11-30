# Python Modules
from datetime import date, timedelta

# FastAPI Modules
from fastapi import status

ITEM = {
    "title": "Black leather wallet",
    "description": "Found near the main library entrance, has a bus card inside.",
    "category": "wallets",
    "location": "Main library",
    "found_on": date.today().isoformat(),
}


async def test_create_requires_auth(make_client):
    anon = await make_client()
    assert (
        await anon.post("/items", json=ITEM)
    ).status_code == status.HTTP_401_UNAUTHORIZED


async def test_item_crud_and_search(make_client):
    finder = await make_client("finder@example.com")
    other = await make_client("other@example.com")
    anon = await make_client()

    res = await finder.post("/items", json=ITEM)
    assert res.status_code == status.HTTP_201_CREATED, res.text
    item = res.json()
    assert item["status"] == "open"

    await finder.post(
        "/items",
        json={
            **ITEM,
            "title": "Blue umbrella",
            "description": "Folding umbrella left on a bench.",
            "category": "other",
            "location": "Gym",
        },
    )

    page = (await anon.get("/items")).json()
    assert page["total"] == 2

    found = (await anon.get("/items", params={"q": "LIBRARY"})).json()
    assert [i["id"] for i in found["items"]] == [item["id"]]

    by_cat = (await anon.get("/items", params={"category": "other"})).json()
    assert by_cat["total"] == 1

    assert (await anon.get(f"/items/{item['id']}")).status_code == status.HTTP_200_OK
    assert (await anon.get("/items/9999")).status_code == status.HTTP_404_NOT_FOUND

    forbidden = await other.patch(f"/items/{item['id']}", json={"title": "Mine now"})
    assert forbidden.status_code == status.HTTP_403_FORBIDDEN

    patched = await finder.patch(f"/items/{item['id']}", json={"title": "Brown wallet"})
    assert patched.json()["title"] == "Brown wallet"

    mine = (await finder.get("/items/mine")).json()
    assert mine["total"] == 2
    assert (await other.get("/items/mine")).json()["total"] == 0

    assert (
        await other.delete(f"/items/{item['id']}")
    ).status_code == status.HTTP_403_FORBIDDEN
    assert (
        await finder.delete(f"/items/{item['id']}")
    ).status_code == status.HTTP_204_NO_CONTENT
    assert (
        await anon.get(f"/items/{item['id']}")
    ).status_code == status.HTTP_404_NOT_FOUND


async def test_item_validation(make_client):
    finder = await make_client("finder@example.com")
    future = (date.today() + timedelta(days=2)).isoformat()
    assert (
        await finder.post("/items", json={**ITEM, "found_on": future})
    ).status_code == status.HTTP_422_UNPROCESSABLE_CONTENT
    assert (
        await finder.post("/items", json={**ITEM, "category": "spaceship"})
    ).status_code == status.HTTP_422_UNPROCESSABLE_CONTENT
    assert (
        await finder.post("/items", json={**ITEM, "title": "a"})
    ).status_code == status.HTTP_422_UNPROCESSABLE_CONTENT


async def test_finder_marks_item_returned_and_reopens(make_client):
    finder = await make_client("finder@example.com")
    other = await make_client("other@example.com")
    item = (await finder.post("/items", json=ITEM)).json()
    url = f"/items/{item['id']}"

    claim = (
        await other.post(
            f"{url}/claims",
            json={"message": "It has my student card with the name Ann Lee inside."},
        )
    ).json()

    assert (
        await other.patch(url, json={"status": "returned"})
    ).status_code == status.HTTP_403_FORBIDDEN

    res = await finder.patch(url, json={"status": "returned"})
    assert res.status_code == status.HTTP_200_OK, res.text
    assert res.json()["status"] == "returned"
    claims = (await finder.get(f"{url}/claims")).json()
    assert {c["id"]: c["status"] for c in claims} == {claim["id"]: "rejected"}

    res = await finder.patch(url, json={"status": "open"})
    assert res.status_code == status.HTTP_200_OK, res.text
    assert res.json()["status"] == "open"


async def test_cannot_reopen_item_with_approved_claim(make_client):
    finder = await make_client("finder@example.com")
    owner = await make_client("owner@example.com")
    item = (await finder.post("/items", json=ITEM)).json()
    url = f"/items/{item['id']}"

    claim = (
        await owner.post(
            f"{url}/claims",
            json={"message": "It has my student card with the name Ann Lee inside."},
        )
    ).json()
    assert (
        await finder.post(f"/claims/{claim['id']}/approve")
    ).status_code == status.HTTP_200_OK

    assert (
        await finder.patch(url, json={"status": "open"})
    ).status_code == status.HTTP_409_CONFLICT
    assert (await finder.get(url)).json()["status"] == "returned"


async def _seed(client, rows):
    ids = {}
    for row in rows:
        res = await client.post("/items", json={**ITEM, **row})
        assert res.status_code == status.HTTP_201_CREATED, res.text
        ids[row["title"]] = res.json()["id"]
    return ids


async def test_list_filters(make_client):
    finder = await make_client("finder@example.com")
    anon = await make_client()
    today = date.today()
    ids = await _seed(
        finder,
        [
            {
                "title": "Red umbrella",
                "category": "other",
                "location": "Gym hall",
                "found_on": (today - timedelta(days=10)).isoformat(),
            },
            {
                "title": "Car keys",
                "category": "keys",
                "location": "Main library",
                "found_on": (today - timedelta(days=3)).isoformat(),
                "image_url": "https://example.com/keys.jpg",
            },
            {
                "title": "House keys",
                "category": "keys",
                "location": "Cafeteria",
                "found_on": today.isoformat(),
            },
        ],
    )

    async def titles(**params):
        res = await anon.get("/items", params=params)
        assert res.status_code == status.HTTP_200_OK, res.text
        return sorted(i["title"] for i in res.json()["items"])

    assert await titles(category="keys") == ["Car keys", "House keys"]
    assert await titles(location="LIBRARY") == ["Car keys"]
    assert await titles(location="100%") == []  # LIKE wildcards are escaped
    assert await titles(has_image="true") == ["Car keys"]
    assert await titles(has_image="false") == ["House keys", "Red umbrella"]
    assert await titles(found_from=(today - timedelta(days=5)).isoformat()) == [
        "Car keys",
        "House keys",
    ]
    assert await titles(found_to=(today - timedelta(days=5)).isoformat()) == [
        "Red umbrella"
    ]
    assert await titles(
        found_from=(today - timedelta(days=5)).isoformat(),
        found_to=(today - timedelta(days=1)).isoformat(),
    ) == ["Car keys"]

    # Filters combine with each other and with search.
    assert await titles(category="keys", has_image="false", q="house") == ["House keys"]

    await finder.patch(f"/items/{ids['House keys']}", json={"status": "returned"})
    assert await titles(category="keys", status="open") == ["Car keys"]
    assert await titles(category="keys", status="returned") == ["House keys"]


async def test_list_sorting_and_pagination(make_client):
    finder = await make_client("finder@example.com")
    anon = await make_client()
    today = date.today()
    await _seed(
        finder,
        [
            {"title": "beta", "found_on": (today - timedelta(days=1)).isoformat()},
            {"title": "Alpha", "found_on": (today - timedelta(days=5)).isoformat()},
            {"title": "gamma", "found_on": (today - timedelta(days=5)).isoformat()},
            {"title": "Delta", "found_on": today.isoformat()},
        ],
    )

    async def order(**params):
        res = await anon.get("/items", params=params)
        assert res.status_code == status.HTTP_200_OK, res.text
        return [i["title"] for i in res.json()["items"]]

    # Default: newest found first; ties broken by newest id.
    assert await order() == ["Delta", "beta", "gamma", "Alpha"]
    assert await order(sort="found_on", order="asc") == [
        "Alpha",
        "gamma",
        "beta",
        "Delta",
    ]
    # Title sort ignores case.
    assert await order(sort="title", order="asc") == ["Alpha", "beta", "Delta", "gamma"]
    assert await order(sort="title", order="desc") == [
        "gamma",
        "Delta",
        "beta",
        "Alpha",
    ]
    assert await order(sort="created_at", order="asc") == [
        "beta",
        "Alpha",
        "gamma",
        "Delta",
    ]

    # Pages of a sorted list don't overlap and add up to the whole list.
    page1 = (await anon.get("/items", params={"sort": "title", "limit": 3})).json()
    page2 = (
        await anon.get("/items", params={"sort": "title", "limit": 3, "offset": 3})
    ).json()
    assert page1["total"] == page2["total"] == 4
    assert len(page1["items"]) == 3 and len(page2["items"]) == 1
    seen = [i["id"] for i in page1["items"] + page2["items"]]
    assert len(set(seen)) == 4


async def test_list_rejects_bad_params(make_client):
    anon = await make_client()
    today = date.today()
    bad = [
        {"sort": "price"},
        {"order": "sideways"},
        {"category": "spaceship"},
        {"status": "lost"},
        {"has_image": "maybe"},
        {"found_from": "yesterday"},
        {"limit": 0},
        {"limit": 51},
        {"offset": -1},
        {
            "found_from": today.isoformat(),
            "found_to": (today - timedelta(days=1)).isoformat(),
        },
    ]
    for params in bad:
        res = await anon.get("/items", params=params)
        assert res.status_code == status.HTTP_422_UNPROCESSABLE_CONTENT, (
            params,
            res.text,
        )
