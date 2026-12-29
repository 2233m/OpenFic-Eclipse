# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Project-local books and portable activation rules for imported world entries."""

from pydantic import BaseModel, Field
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import col

from app.core.errors import NotFoundError
from app.storage.models.world_book import WorldBook


class Activation(BaseModel):
    constant: bool = False
    group: str = ""
    group_weight: int = Field(100, ge=0, le=1000000)
    group_override: bool = False
    outlet: str = ""
    delay: int = Field(0, ge=0, le=100000)
    sticky: int = Field(0, ge=0, le=100000)
    cooldown: int = Field(0, ge=0, le=100000)
    prevent_recursion: bool = False
    exclude_recursion: bool = False
    keys: list[str] = Field(default_factory=list)
    secondary: list[str] = Field(default_factory=list)
    logic: int = Field(0, ge=0, le=3)
    case_sensitive: bool = False
    whole_words: bool = False
    scan: int = Field(2, ge=0, le=1000)
    position: int = Field(0, ge=0, le=7)
    depth: int = Field(4, ge=0, le=10000)
    role: int = Field(0, ge=0, le=2)
    order: int = 100
    probability: int = Field(100, ge=0, le=100)


def parse_activation(raw: dict) -> dict:
    ext = raw.get("extensions")
    data = {**(ext if isinstance(ext, dict) else {}), **raw}

    def number(key: str, default: int, maximum: int) -> int:
        try:
            return max(0, min(maximum, int(data.get(key, default))))
        except (TypeError, ValueError, OverflowError):
            return default

    def keys(key: str, alternate: str) -> list[str]:
        value = data.get(key, data.get(alternate))
        if isinstance(value, str):
            value = value.split(",")
        if not isinstance(value, list):
            return []
        return [s.strip() for s in value if isinstance(s, str) and s.strip()]

    return Activation(
        constant=data.get("constant", not keys("key", "keys")) is True,
        group=str(data.get("group") or "").strip(),
        group_weight=number("groupWeight", 100, 1000000),
        group_override=data.get("groupOverride") is True,
        outlet=str(data.get("outletName") or data.get("outlet_name") or "").strip(),
        delay=number("delay", 0, 100000),
        sticky=number("sticky", 0, 100000),
        cooldown=number("cooldown", 0, 100000),
        prevent_recursion=data.get("preventRecursion") is True,
        exclude_recursion=data.get("excludeRecursion") is True,
        keys=keys("key", "keys"),
        secondary=keys("keysecondary", "secondary_keys")
        if data.get("selective") is not False
        else [],
        logic=number("selectiveLogic", 0, 3),
        case_sensitive=bool(data.get("caseSensitive", data.get("case_sensitive"))),
        whole_words=bool(data.get("matchWholeWords")),
        scan=number("scanDepth", 2, 1000),
        position=1
        if data.get("position") == "after_char"
        else number("position", 0, 7),
        depth=number("depth", 4, 10000),
        role=number("role", 0, 2),
        order=number("order", number("insertion_order", 100, 1000000), 1000000),
        probability=number("probability", 100, 100)
        if data.get("useProbability") is not False
        else 100,
    ).model_dump()


async def list_books(session: AsyncSession, world_info_id: str) -> list[WorldBook]:
    result = await session.scalars(
        select(WorldBook)
        .where(col(WorldBook.world_info_id) == world_info_id)
        .order_by(col(WorldBook.name), col(WorldBook.id))
    )
    return list(result)


async def get_book(
    session: AsyncSession, world_info_id: str, book_id: str
) -> WorldBook:
    book = await session.get(WorldBook, book_id)
    if not book or book.world_info_id != world_info_id:
        raise NotFoundError("世界书不存在")
    return book


async def load_project_entries(
    session: AsyncSession, project_id: str
) -> list[tuple[Activation, str]]:
    from app.storage.models.world_info import WorldInfo
    from app.storage.models.world_info_entry import WorldInfoEntry

    statement = (
        select(col(WorldInfoEntry.activation), col(WorldInfoEntry.content))
        .outerjoin(WorldBook, col(WorldBook.id) == col(WorldInfoEntry.book_id))
        .join(WorldInfo, col(WorldInfo.id) == col(WorldInfoEntry.world_info_id))
        .where(
            col(WorldInfo.project_id) == project_id,
            or_(
                col(WorldInfoEntry.book_id).is_(None),
                and_(
                    col(WorldBook.world_info_id) == col(WorldInfo.id),
                    col(WorldBook.enabled).is_(True),
                ),
            ),
            col(WorldInfoEntry.is_enabled).is_(True),
        )
        .order_by(col(WorldInfoEntry.order))
    )
    rows = (await session.execute(statement)).all()
    return [
        (Activation.model_validate(rule or {"constant": True}), text)
        for rule, text in rows
        if text
    ]
