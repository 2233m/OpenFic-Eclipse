# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
from sqlmodel import Field, SQLModel

from app.core.ids import generate_id


class TavernPreset(SQLModel, table=True):
    __tablename__ = "tavern_presets"

    id: str = Field(default_factory=generate_id, primary_key=True)
    name: str
    content: str
