# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Validated, portable subset of a SillyTavern Chat Completion preset."""

import hashlib
from typing import Literal, Self

from pydantic import BaseModel, ConfigDict, Field, model_validator
from sqlalchemy.ext.asyncio import AsyncSession

from app.storage.models.tavern_preset import TavernPreset
from app.storage.repos import setting_repo

ACTIVE_KEY = "active_tavern_preset"


# Pin source bytes, not the editable identifier. No imported helper scripts,
# browser APIs, Python objects, filesystem, or networking are exposed to JS.
TEMPLATES = {
    "ry-uni-mvu-initvar": "c5a883a8fd5301a7669c0c68caf9fdb144c915e4a11f0d7e04ccfb2e31af0eb7",
    "ry-uni-mvu-template": "3b60b9fe3f66c84cf908142d893610ff2f33abab70f3cea4480d83b67dee8370",
    "ry-uni-mvu-rules": "89ce3abe4084751d8e797e8f97d272a9b21bc6fea7eb4c01cc7314d3da4554d3",
    "ry-uni-mvu-format": "b390dc29326277d6a4ae781348bb996d16b45b08eb93e68040ec39cef0bae492",
    "ry-uni-mvu-extra-order": "5e1b1b05ff1d917520a72ee133c082220ede6f975031aa5ae925e4b535aa41d1",
    "7921e1c4-756c-4b92-8ad3-4639b204cac9": "8468a31e1c6d1b905b65cd4279e34ee4b3832bf85f0f7e1b9f5427c8f4b78840",
    "266be898-2f14-4731-af30-12e58d223a88": "eade53e838002f6f8e3f76723b39c133e5d03abb0101d2ac3e52d323180806bf",
    "dd3deba2-209c-4f09-b36d-1660576a70dd": "0a5354d124ac5fcc27dbe82bdb9ebae186ee1eaa5b21bb37b6fb063416159f8d",
    "ry-cot-yunshui-ejs": "a8295053b859df0c51759d52a160650129230cecf8a3f6d88f7a93de7d0b3bb5",
}


class PresetFields(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Sampling(PresetFields):
    temperature: float | None = Field(None, ge=0, le=2)
    top_p: float | None = Field(None, ge=0, le=1)
    top_k: int | None = Field(None, ge=0, le=128)
    min_p: float | None = Field(None, ge=0, le=1)
    top_a: float | None = Field(None, ge=0, le=1)
    frequency_penalty: float | None = Field(None, ge=-2, le=2)
    presence_penalty: float | None = Field(None, ge=-2, le=2)
    repetition_penalty: float | None = Field(None, ge=0, le=2)
    max_tokens: int | None = Field(None, ge=1, le=2_000_000)


class RegexRule(PresetFields):
    name: str = Field(max_length=256)
    enabled: bool
    placement: list[Literal[1, 2]] = Field(max_length=2)
    target: Literal["history", "display"]
    pattern: str = Field(min_length=1, max_length=4096)
    replacement: str = Field(max_length=32768)
    min_depth: int | None = Field(None, ge=0, le=100000)
    max_depth: int | None = Field(None, ge=0, le=100000)


class Prompt(PresetFields):
    template: bool = False
    identifier: str = Field(min_length=1, max_length=256)
    name: str = Field(max_length=512)
    role: Literal["system", "assistant", "user"] = "system"
    content: str = Field(default="", max_length=2_000_000)
    enabled: bool = True
    depth: int | None = Field(None, ge=0, le=10000)
    order: int = Field(100, ge=0, le=10000)


class DialogueEntry(PresetFields):
    cooldown: int = Field(0, ge=0, le=6)
    order: int = Field(100, ge=0, le=10000)
    era: Literal["modern", "ancient", "fantasy", "any"] = "any"
    name: str = Field(max_length=200)
    enabled: bool
    keys: list[str] = Field(max_length=256)
    lines: list[str] = Field(max_length=500)
    count: int = Field(ge=1, le=10)
    slot: Literal["core", "tail"]


class DialogueBook(PresetFields):
    name: str = Field(max_length=200)
    enabled: bool
    entries: list[DialogueEntry] = Field(max_length=200)


class Reading(PresetFields):
    speakers: list[Literal["ming", "ri", "yue", "custom"]] = Field(
        min_length=1, max_length=4
    )
    instruction: str = Field("", max_length=3000)


class Preset(PresetFields):
    reading: Reading | None = None
    prefix_cache: bool = False
    recall: int = Field(0, ge=0, le=30)
    continue_limit: int = Field(0, ge=0, le=3)
    separate_status: bool = False
    status_model: str = Field("", max_length=128)
    opening: str = Field("", max_length=8000)
    replacements: dict[str, str] = Field(default_factory=dict, max_length=100)

    history_window: int | None = Field(None, ge=0, le=10000)
    rules: list[RegexRule] = Field(default_factory=list, max_length=128)
    books: list[DialogueBook] = Field(default_factory=list, max_length=20)
    prompts: list[Prompt] = Field(max_length=2000)
    sampling: Sampling = Field(default_factory=Sampling)
    use_sampling: bool = True
    user: str = Field(default="作者", max_length=80)
    char: str = Field(default="写作助手", max_length=80)

    @model_validator(mode="after")
    def validate_prompts(self) -> Self:
        if any(
            not key or len(key) > 120 or len(value) > 240
            for key, value in self.replacements.items()
        ):
            raise ValueError("Invalid replacement")
        if sum(len(r.pattern) + len(r.replacement) for r in self.rules) > 500_000:
            raise ValueError("Regex data too long")
        for p in self.prompts:
            if p.template and hashlib.sha256(
                p.content.encode()
            ).hexdigest() != TEMPLATES.get(p.identifier):
                raise ValueError("Unsupported template version")
        ids = {p.identifier for p in self.prompts}
        if len(ids) != len(self.prompts) or "chatHistory" not in ids:
            raise ValueError("Expected unique prompts and one chatHistory marker")
        if not any(
            p.content.strip() for p in self.prompts if p.identifier != "chatHistory"
        ):
            raise ValueError("No usable prompts")
        if sum(len(p.content) for p in self.prompts) > 2_000_000:
            raise ValueError("Prompt text too long")
        return self

    def overrides(self) -> dict:
        return self.sampling.model_dump(exclude_none=True) if self.use_sampling else {}


async def active_id(session: AsyncSession) -> str | None:
    setting = await setting_repo.get_by_key(session, ACTIVE_KEY)
    return (setting.value or None) if setting else None


async def load_active_preset(session: AsyncSession) -> Preset | None:
    preset_id = await active_id(session)
    if not preset_id:
        return None
    row = await session.get(TavernPreset, preset_id)
    if not row:
        return None
    preset = Preset.model_validate_json(row.content)
    if preset.reading:
        from app.storage.services.eclipse_reading import apply_reading

        apply_reading(preset)
    return preset
