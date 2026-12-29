# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""A named collection within a project's existing world info."""

from sqlmodel import Field, SQLModel

from app.core.ids import generate_id


class WorldBook(SQLModel, table=True):
    __tablename__ = "world_books"

    id: str = Field(default_factory=generate_id, primary_key=True)
    world_info_id: str = Field(index=True, foreign_key="world_info.id", ondelete="CASCADE")
    name: str = Field(max_length=200)
    enabled: bool = True
