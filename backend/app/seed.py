"""Fill the database with demo users, found items and claims.

Usage (from backend/):
    uv run python -m app.seed            # seed if no demo data yet
    uv run python -m app.seed --reset    # delete demo data, then seed again
    uv run python -m app.seed --count 200

Only demo accounts (DEMO_EMAILS) and their items/claims are created or
deleted; real accounts are never touched. Output is deterministic for a given
--count and --random-seed, so everyone gets the same demo data.
"""

# Python Modules
import argparse
import asyncio
import random
from dataclasses import dataclass
from datetime import date, datetime, time, timedelta, timezone
from typing import Optional

# Database Modules
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

# Project Modules
from app.core.config import settings
from app.core.security import hash_password
from app.models.claim import Claim, ClaimStatus
from app.models.item import Item, ItemCategory, ItemStatus
from app.models.recovery_case import RecoveryCase
from app.models.saved_item import SavedItem
from app.models.user import User
from app.models.user_preferences import CardDensity, UserPreferences

DEMO_PASSWORD = "Foundly-demo-1"
DEMO_EMAILS = [f"demo{n}@example.com" for n in range(1, 7)]
DEFAULT_COUNT = 120
DAYS_BACK = 180

COLORS = ["Black", "Blue", "Red", "Grey", "Green", "Brown", "White", "Pink", "Navy"]

# category -> (noun, detail a finder would mention)
TEMPLATES: dict[ItemCategory, list[tuple[str, str]]] = {
    ItemCategory.electronics: [
        ("phone", "Screen is cracked in one corner, case has a sticker on the back"),
        ("wireless earbuds case", "Charging case only, one earbud inside"),
        ("laptop charger", "USB-C, the cable is wrapped with tape near the plug"),
        ("power bank", "About half charged, has initials scratched on it"),
        ("smartwatch", "Silicone strap, the face was showing a step counter"),
        ("calculator", "Scientific calculator with a name label on the back"),
    ],
    ItemCategory.wallets: [
        ("leather wallet", "Has a bus card and a library card inside, no cash"),
        ("card holder", "Slim holder with two bank cards and a student ID"),
        ("coin purse", "Zip purse with some coins and a small key charm"),
        ("travel wallet", "Contains a boarding pass stub and a metro card"),
    ],
    ItemCategory.keys: [
        ("house keys", "Three keys on a ring with a bottle-opener keychain"),
        ("car key", "Car key fob with a rubber cover"),
        ("bike lock key", "Single small key on a plastic tag"),
        ("locker key", "Numbered locker key on a spiral wristband"),
        ("key ring", "Five keys and a small torch on a carabiner"),
    ],
    ItemCategory.bags: [
        ("backpack", "Has notebooks and a water bottle inside"),
        ("tote bag", "Canvas tote with groceries receipt in the pocket"),
        ("gym bag", "Contains trainers and a towel"),
        ("laptop sleeve", "Padded sleeve, empty except for a pen"),
        ("pencil case", "Full of pens and a USB stick"),
    ],
    ItemCategory.clothing: [
        ("hoodie", "Size M, has paint marks on one sleeve"),
        ("scarf", "Knitted scarf, looks handmade"),
        ("winter jacket", "Puffer jacket with gloves in the pocket"),
        ("cap", "Baseball cap with an embroidered logo"),
        ("umbrella", "Folding umbrella with a wooden handle"),
        ("pair of gloves", "Leather gloves, lined"),
    ],
    ItemCategory.documents: [
        ("student ID card", "University card in a plastic sleeve"),
        ("passport", "Handed to the front desk, kept in the safe"),
        ("folder of notes", "Lecture notes with a name on the first page"),
        ("driving licence", "Found next to the ticket machine"),
    ],
    ItemCategory.jewelry: [
        ("ring", "Thin band with a small stone"),
        ("necklace", "Chain with a pendant, clasp is broken"),
        ("bracelet", "Beaded bracelet"),
        ("earring", "Single hoop earring"),
        ("watch", "Analogue watch with a metal strap"),
    ],
    ItemCategory.other: [
        ("water bottle", "Steel bottle covered in stickers"),
        ("teddy bear", "Small, well-loved bear"),
        ("sunglasses", "In a hard case"),
        ("headphones", "Over-ear headphones, the cable is missing"),
        ("book", "Library book, due back next week"),
        ("skateboard", "Deck has a hand-drawn design"),
    ],
}

LOCATIONS = [
    "Main library, 2nd floor",
    "Main library entrance",
    "Student union cafe",
    "Cafeteria",
    "Gym changing rooms",
    "Sports hall",
    "Lecture hall A",
    "Lecture hall B",
    "Science building lobby",
    "Engineering lab 3",
    "Bus stop on Campus Road",
    "Bus 12",
    "Metro station exit",
    "Central park bench",
    "Car park level 1",
    "Dormitory laundry room",
    "Computer lab",
    "Music practice rooms",
    "Swimming pool reception",
    "Bookshop",
]

CLAIM_MESSAGES = [
    "It's mine, there should be a sticker with my initials on the inside.",
    "I lost this the same day. I can describe a scratch on the back.",
    "My name is written on a small label underneath.",
    "I think this is mine, I was in that building that afternoon.",
    "This belongs to me, I can show a photo of it from last month.",
]


@dataclass
class SeedResult:
    created: bool
    users: int = 0
    items: int = 0
    returned: int = 0
    claims: int = 0
    cases: int = 0
    saved: int = 0


async def demo_data_exists(db: AsyncSession) -> bool:
    found = await db.scalar(select(User.id).where(User.email.in_(DEMO_EMAILS)))
    return found is not None


async def delete_demo_data(db: AsyncSession) -> None:
    """Remove demo users and everything that belongs to them."""
    user_ids = select(User.id).where(User.email.in_(DEMO_EMAILS))
    item_ids = select(Item.id).where(Item.finder_id.in_(user_ids))
    # Explicit deletes so this works without database-level cascades too.
    await db.execute(
        delete(Claim).where(
            or_(Claim.claimant_id.in_(user_ids), Claim.item_id.in_(item_ids))
        )
    )
    await db.execute(delete(Item).where(Item.finder_id.in_(user_ids)))
    await db.execute(delete(SavedItem).where(SavedItem.user_id.in_(user_ids)))
    await db.execute(
        delete(UserPreferences).where(UserPreferences.user_id.in_(user_ids))
    )
    await db.execute(delete(RecoveryCase).where(RecoveryCase.owner_id.in_(user_ids)))
    await db.execute(delete(User).where(User.email.in_(DEMO_EMAILS)))
    await db.commit()
    # Bulk deletes bypass the session; forget the deleted objects too.
    db.expunge_all()


def _created_at(found_on: date, rng: random.Random, now: datetime) -> datetime:
    """Posted a few hours to a few days after it was found, never in the future."""
    found = datetime.combine(found_on, time(hour=rng.randint(8, 20)), timezone.utc)
    return min(found + timedelta(hours=rng.randint(1, 72)), now)


async def seed(
    db: AsyncSession,
    *,
    count: int = DEFAULT_COUNT,
    random_seed: int = 42,
    reset: bool = False,
    today: Optional[date] = None,
) -> SeedResult:
    if reset:
        await delete_demo_data(db)
    elif await demo_data_exists(db):
        return SeedResult(created=False)

    rng = random.Random(random_seed)
    today = today or date.today()
    now = datetime.now(timezone.utc)

    password = hash_password(DEMO_PASSWORD)
    users = [User(email=email, hashed_password=password) for email in DEMO_EMAILS]
    db.add_all(users)
    await db.flush()

    categories = list(TEMPLATES)
    items: list[Item] = []
    for n in range(count):
        # Cycle categories so every one is well represented.
        category = categories[n % len(categories)]
        noun, detail = rng.choice(TEMPLATES[category])
        color = rng.choice(COLORS)
        location = rng.choice(LOCATIONS)
        found_on = today - timedelta(days=rng.randint(0, DAYS_BACK))
        has_image = rng.random() < 0.4
        items.append(
            Item(
                title=f"{color} {noun}",
                description=f"{detail}. Found at {location.lower()}.",
                category=category,
                location=location,
                found_on=found_on,
                image_url=(
                    f"https://picsum.photos/seed/foundly-{n}/640/480"
                    if has_image
                    else None
                ),
                status=ItemStatus.open,
                finder_id=rng.choice(users).id,
                created_at=_created_at(found_on, rng, now),
            )
        )
    db.add_all(items)
    await db.flush()

    claims: list[Claim] = []
    returned = 0
    for item in items:
        others = [u for u in users if u.id != item.finder_id]
        roll = rng.random()
        if roll < 0.25:
            # Returned through an approved claim, possibly beating other claimants.
            owner, *rest = rng.sample(others, k=rng.randint(1, 3))
            claims.append(_claim(item, owner, ClaimStatus.approved, rng))
            claims.extend(_claim(item, u, ClaimStatus.rejected, rng) for u in rest)
            item.status = ItemStatus.returned
            returned += 1
        elif roll < 0.45:
            # Still open with pending claims waiting for the finder.
            for u in rng.sample(others, k=rng.randint(1, 2)):
                claims.append(_claim(item, u, ClaimStatus.pending, rng))
        elif roll < 0.5:
            # Open again after a claim was declined.
            claims.append(_claim(item, rng.choice(others), ClaimStatus.rejected, rng))
    db.add_all(claims)
    await db.flush()

    cases, linked = _seed_cases(items, claims, users, rng, today, now)
    db.add_all(cases)
    await db.flush()
    for claim, case in linked:
        claim.recovery_case_id = case.id

    saved = _seed_saved_items(items, users, rng)
    db.add_all(saved)
    # Give one demo user non-default preferences so syncing is visible.
    db.add(
        UserPreferences(
            user_id=users[0].id, page_size=24, card_density=CardDensity.compact
        )
    )
    await db.commit()

    return SeedResult(
        created=True,
        users=len(users),
        items=len(items),
        returned=returned,
        claims=len(claims),
        cases=len(cases),
        saved=len(saved),
    )


LOST_PHRASES = [
    "I think I left it there in the afternoon.",
    "Noticed it was missing when I got home.",
    "Had it with me until lunch, then it was gone.",
    "Must have fallen out of my bag.",
]


def _case_for(
    item: Item, owner: User, rng: random.Random, today: date, now: datetime
) -> RecoveryCase:
    """A lost report describing roughly the same thing as `item`."""
    lost_on = min(item.found_on - timedelta(days=rng.randint(0, 2)), today)
    created = datetime.combine(lost_on, time(hour=rng.randint(8, 22)), timezone.utc)
    created = min(created + timedelta(hours=rng.randint(1, 12)), now)
    return RecoveryCase(
        owner_id=owner.id,
        title=item.title,
        description=f"{item.description.split('.')[0]}. {rng.choice(LOST_PHRASES)}",
        category=item.category,
        location=item.location,
        lost_on=lost_on,
        created_at=created,
        updated_at=created,
    )


def _seed_cases(
    items: list[Item],
    claims: list[Claim],
    users: list[User],
    rng: random.Random,
    today: date,
    now: datetime,
) -> tuple[list[RecoveryCase], list[tuple[Claim, RecoveryCase]]]:
    """Lost reports in every state, plus which claims were filed from them.

    - Many claims were filed from a report, so those reports end up recovered
      (approved), claimed (pending) or searching again (rejected).
    - Each demo user also has a report that's still searching with likely
      matches among the open items, and one they closed.
    """
    by_id = {item.id: item for item in items}
    cases: list[RecoveryCase] = []
    linked: list[tuple[Claim, RecoveryCase]] = []
    for claim in claims:
        if rng.random() < 0.6:
            owner = next(u for u in users if u.id == claim.claimant_id)
            case = _case_for(by_id[claim.item_id], owner, rng, today, now)
            cases.append(case)
            linked.append((claim, case))

    open_items = [i for i in items if i.status == ItemStatus.open]
    for user in users:
        candidates = [i for i in open_items if i.finder_id != user.id]
        searching, closed = rng.sample(candidates, k=2)
        cases.append(_case_for(searching, user, rng, today, now))
        old = _case_for(closed, user, rng, today, now)
        old.closed_at = min(old.created_at + timedelta(days=rng.randint(3, 20)), now)
        cases.append(old)

    return cases, linked


SAVED_NOTES = [
    "",
    "Looks like mine, check the zip pocket",
    "Ask the finder about the keyring",
    "Same colour as my sister's",
]


def _seed_saved_items(
    items: list[Item], users: list[User], rng: random.Random
) -> list[SavedItem]:
    """Each demo user bookmarks a few open items someone else found."""
    open_items = [i for i in items if i.status == ItemStatus.open]
    saved = []
    for user in users:
        candidates = [i for i in open_items if i.finder_id != user.id]
        for item in rng.sample(candidates, k=3):
            saved.append(
                SavedItem(
                    user_id=user.id, item_id=item.id, note=rng.choice(SAVED_NOTES)
                )
            )
    return saved


def _claim(item: Item, user: User, status: ClaimStatus, rng: random.Random) -> Claim:
    return Claim(
        item_id=item.id,
        claimant_id=user.id,
        message=rng.choice(CLAIM_MESSAGES),
        status=status,
        created_at=item.created_at + timedelta(hours=rng.randint(1, 48)),
    )


async def _main(args: argparse.Namespace) -> None:
    # Project Modules
    from app.database.session import AsyncSessionLocal, engine

    async with AsyncSessionLocal() as db:
        result = await seed(
            db, count=args.count, random_seed=args.random_seed, reset=args.reset
        )
        total = await db.scalar(select(func.count(Item.id)))
    await engine.dispose()

    if not result.created:
        print("Demo data already exists. Use --reset to recreate it.")
    else:
        print(
            f"Created {result.users} demo users, {result.items} items "
            f"({result.returned} returned), {result.claims} claims and "
            f"{result.cases} lost item reports, {result.saved} saved items."
        )
    print(f"Items in database: {total}")
    print(f"Demo logins: {', '.join(DEMO_EMAILS)} / password: {DEMO_PASSWORD}")


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed Foundly with demo data.")
    parser.add_argument("--count", type=int, default=DEFAULT_COUNT)
    parser.add_argument("--random-seed", type=int, default=42)
    parser.add_argument(
        "--reset", action="store_true", help="delete demo data first, then seed"
    )
    parser.add_argument(
        "--force",
        action="store_true",
        help="allow running when ENVIRONMENT=production",
    )
    args = parser.parse_args()
    if args.count < 1:
        parser.error("--count must be at least 1")
    if settings.environment == "production" and not args.force:
        parser.error("refusing to seed a production database without --force")
    asyncio.run(_main(args))


if __name__ == "__main__":
    main()
