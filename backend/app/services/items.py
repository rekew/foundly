# Python Modules
from datetime import date
from typing import Optional

# Database Modules
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

# Project Modules
from app.models.claim import Claim, ClaimStatus
from app.models.item import Item, ItemCategory, ItemStatus
from app.models.user import User
from app.schemas.item import ItemCreate, ItemSortField, ItemUpdate, SortOrder
from app.services.errors import ConflictError, NotFoundError, PermissionDeniedError


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _contains(term: str) -> str:
    return f"%{_escape_like(term.strip().lower())}%"


_SORT_COLUMNS = {
    ItemSortField.found_on: Item.found_on,
    ItemSortField.created_at: Item.created_at,
    ItemSortField.title: func.lower(Item.title),
}


async def list_items(
    db: AsyncSession,
    *,
    q: Optional[str] = None,
    category: Optional[ItemCategory] = None,
    status: Optional[ItemStatus] = None,
    location: Optional[str] = None,
    found_from: Optional[date] = None,
    found_to: Optional[date] = None,
    has_image: Optional[bool] = None,
    finder_id: Optional[int] = None,
    sort: ItemSortField = ItemSortField.found_on,
    order: SortOrder = SortOrder.desc,
    limit: int = 12,
    offset: int = 0,
) -> tuple[list[Item], int]:
    conditions = []
    if q and q.strip():
        pattern = _contains(q)
        conditions.append(
            or_(
                func.lower(Item.title).like(pattern, escape="\\"),
                func.lower(Item.description).like(pattern, escape="\\"),
                func.lower(Item.location).like(pattern, escape="\\"),
            )
        )
    if category is not None:
        conditions.append(Item.category == category)
    if status is not None:
        conditions.append(Item.status == status)
    if location and location.strip():
        conditions.append(
            func.lower(Item.location).like(_contains(location), escape="\\")
        )
    if found_from is not None:
        conditions.append(Item.found_on >= found_from)
    if found_to is not None:
        conditions.append(Item.found_on <= found_to)
    if has_image is True:
        conditions.append(Item.image_url.is_not(None))
    elif has_image is False:
        conditions.append(Item.image_url.is_(None))
    if finder_id is not None:
        conditions.append(Item.finder_id == finder_id)

    column = _SORT_COLUMNS[sort]
    # Item.id breaks ties so pages never overlap or skip rows.
    ordering = (
        (column.asc(), Item.id.asc())
        if order == SortOrder.asc
        else (column.desc(), Item.id.desc())
    )

    total = await db.scalar(select(func.count(Item.id)).where(*conditions))
    result = await db.execute(
        select(Item).where(*conditions).order_by(*ordering).limit(limit).offset(offset)
    )
    return list(result.scalars().all()), total or 0


async def get_item(db: AsyncSession, item_id: int) -> Item:
    item = await db.get(Item, item_id)
    if item is None:
        raise NotFoundError("Item not found")
    return item


async def get_owned_item(db: AsyncSession, item_id: int, user: User) -> Item:
    item = await get_item(db, item_id)
    if item.finder_id != user.id:
        raise PermissionDeniedError("Only the finder can manage this item")
    return item


async def create_item(db: AsyncSession, payload: ItemCreate, finder: User) -> Item:
    data = payload.model_dump()
    if data["image_url"] is not None:
        data["image_url"] = str(data["image_url"])
    item = Item(**data, finder_id=finder.id)
    db.add(item)
    await db.commit()
    await db.refresh(item)
    return item


async def update_item(
    db: AsyncSession, item_id: int, payload: ItemUpdate, user: User
) -> Item:
    item = await get_owned_item(db, item_id, user)
    data = payload.model_dump(exclude_unset=True)
    if "image_url" in data and data["image_url"] is not None:
        data["image_url"] = str(data["image_url"])
    new_status = data.pop("status", None)
    if new_status is not None and new_status != item.status:
        await _apply_status_change(db, item, new_status)
    for field, value in data.items():
        if value is None and field != "image_url":
            continue
        setattr(item, field, value)
    await db.commit()
    await db.refresh(item)
    return item


async def _apply_status_change(
    db: AsyncSession, item: Item, new_status: ItemStatus
) -> None:
    if new_status == ItemStatus.returned:
        # Returned outside the app: close out any claims still waiting for review.
        await db.execute(
            update(Claim)
            .where(Claim.item_id == item.id, Claim.status == ClaimStatus.pending)
            .values(status=ClaimStatus.rejected)
            .execution_options(synchronize_session=False)
        )
    else:
        approved = await db.scalar(
            select(Claim.id).where(
                Claim.item_id == item.id, Claim.status == ClaimStatus.approved
            )
        )
        if approved is not None:
            raise ConflictError(
                "This item was returned through an approved claim and cannot be reopened"
            )
    item.status = new_status


async def delete_item(db: AsyncSession, item_id: int, user: User) -> None:
    item = await get_owned_item(db, item_id, user)
    await db.delete(item)
    await db.commit()
