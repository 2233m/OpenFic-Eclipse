# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Manage the shared preset library. Import never activates a preset."""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import col

from app.api.agent_settings_lock import require_agent_settings_unlocked
from app.storage.database import get_session
from app.storage.models.tavern_preset import TavernPreset
from app.storage.repos import setting_repo
from app.storage.services.tavern_presets import (
    ACTIVE_KEY,
    TEMPLATES,
    Preset,
    active_id,
    load_active_preset,
)

router = APIRouter(prefix="/tavern-presets", tags=["tavern-presets"])
Session = Annotated[AsyncSession, Depends(get_session)]


class PresetInput(BaseModel, extra="forbid"):
    name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)
    ]
    preset: Preset


class Selection(BaseModel):
    active_id: str | None


async def _get(session: AsyncSession, preset_id: str) -> TavernPreset:
    row = await session.get(TavernPreset, preset_id)
    if row is None:
        raise HTTPException(404, "Preset not found")
    return row


@router.get("")
async def list_presets(session: Session) -> dict:
    statement = select(col(TavernPreset.id), col(TavernPreset.name)).order_by(
        col(TavernPreset.name), col(TavernPreset.id)
    )
    rows = (await session.execute(statement)).mappings().all()
    return {"items": [dict(row) for row in rows], "active_id": await active_id(session)}


@router.post("", status_code=201)
async def create_preset(data: PresetInput, session: Session) -> dict:
    await require_agent_settings_unlocked(session)
    row = TavernPreset(name=data.name, content=data.preset.model_dump_json())
    session.add(row)
    await session.flush()
    return {"id": row.id}


@router.put("/active", status_code=204)
async def select_preset(data: Selection, session: Session) -> None:
    await require_agent_settings_unlocked(session)
    if data.active_id is not None:
        await _get(session, data.active_id)
    await setting_repo.upsert(session, ACTIVE_KEY, data.active_id or "")


@router.get("/compatibility/templates")
async def supported_templates() -> dict:
    return TEMPLATES


@router.post("/compatibility/state")
def preview_state(blocks: Annotated[list[str], Field(max_length=500)]) -> dict:
    from app.agent_runtime.context.eclipse import replay

    if sum(map(len, blocks)) > 4_000_000:
        raise HTTPException(413, "Too much status data")
    return replay(blocks)


@router.get("/active/display")
async def display_rules(session: Session) -> list:
    preset = await load_active_preset(session)
    return (
        [r for r in preset.rules if r.target == "display" and r.enabled]
        if preset
        else []
    )


@router.get("/{preset_id}", response_model_exclude_none=True)
async def read_preset(preset_id: str, session: Session) -> PresetInput:
    row = await _get(session, preset_id)
    return PresetInput(name=row.name, preset=Preset.model_validate_json(row.content))


@router.put("/{preset_id}", status_code=204)
async def update_preset(preset_id: str, data: PresetInput, session: Session) -> None:
    await require_agent_settings_unlocked(session)
    row = await _get(session, preset_id)
    row.name = data.name
    row.content = data.preset.model_dump_json()
    await session.flush()


@router.delete("/{preset_id}", status_code=204)
async def delete_preset(preset_id: str, session: Session) -> None:
    await require_agent_settings_unlocked(session)
    row = await _get(session, preset_id)
    if await active_id(session) == preset_id:
        await setting_repo.upsert(session, ACTIVE_KEY, "")
    await session.delete(row)
    await session.flush()


class WorkbenchMessage(BaseModel, extra="forbid"):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=100000)


class WorkbenchInput(BaseModel, extra="forbid"):
    project_id: str = Field(min_length=1, max_length=100)
    messages: list[WorkbenchMessage] = Field(min_length=1, max_length=60)
    mode: Literal[
        "preview",
        "companion",
        "summary",
        "outline",
        "character",
        "persona",
        "rewrite",
        "memory",
    ] = "preview"
    model_id: str | None = None
    persona: str = Field("", max_length=4000)
    memory: str = Field("", max_length=8000)
    preview_session_id: str | None = Field(None, min_length=1, max_length=64)


_TASKS = {
    "companion": "你是独立的创作陪伴助手。与作者讨论问题，不推进主线剧情。使用纯文本直接回答，省略故事标签、行动选项和状态结算。",
    "memory": "只整理独立陪聊的记忆。把已有记忆与这段对话合并为简洁的事实、偏好、决定与未解决事项。区分创作设定和用户事实，不推进剧情，不使用标签，最多 800 字。",
    "summary": "将所给正文整理成剧情总纲，列出时间线、人物关系、关键设定、未解伏笔。只返回可放入世界书的内容。",
    "outline": "概括本段发生的事件和状态变化。仅输出简短的 <outline_record> 摘要。",
    "character": "为作者生成一份完整的故事角色档案，包含动机、关系、口吻和行为边界。",
    "persona": "根据作者提供的资料整理用户人设，未知信息保留空白。",
    "rewrite": "润色用户给出的正文，保持原有人称、情节和事实，只返回改写结果。",
}


@router.post("/chat/workbench")
async def workbench(data: WorkbenchInput, session: Session) -> dict:
    from app.agent_runtime.context.tavern_chat import load_chat
    from app.agent_runtime.context.tavern import apply_preset
    from app.agent_runtime.context.types import ContextMessage
    from app.agent_runtime.context.processors.to_langchain import to_langchain_messages
    from app.agent_runtime.content_blocks import extract_text_content
    from app.agent_runtime.model_config import to_client_model_config
    from app.models.clients.model_factory import create_chat_model, ModelConfig
    from app.api.routers.agent_runtime import _resolve_model_config
    from app.storage.repos import project_repo

    if not await project_repo.get_by_id(session, data.project_id):
        raise HTTPException(404, "Unknown project")
    if (
        data.messages[-1].role != "user"
        or sum(len(m.content) for m in data.messages) > 300000
    ):
        raise HTTPException(422, "Invalid chat history")
    preset, entries = await load_chat(session, data.project_id)
    history = [
        ContextMessage(m.role, m.content, metadata={"part": "history"})
        for m in data.messages
    ]
    trace = []
    raw_history = None
    included = 0
    if data.preview_session_id:
        if data.mode != "preview":
            raise HTTPException(422, "Session inspection is local only")
        from app.agent_runtime.persistence.loader import _message_metadata

        rows = await _status_rows(
            session, data.project_id, data.preview_session_id, include_user=True
        )
        raw_history = [
            {
                "role": "assistant",
                "content": row.content,
                "eclipse_state": _message_metadata(row).get(
                    "eclipse_state", row.content
                ),
            }
            for row in rows
            if row.role == "assistant"
        ]
        # Include complete turns only. Never expose tool output, reasoning,
        # hidden rows, other projects or the text of attached files.
        room = 300000 - sum(len(m.content) for m in history)
        for row in reversed(rows[-40:]):
            room -= len(row.content)
            if room < 0:
                break
            history.insert(
                0, ContextMessage(row.role, row.content, metadata={"part": "history"})
            )
            included += 1
    if preset and data.mode in ("companion", "memory"):
        # Eclipse drops older user requests for story generation. In a
        # separate companion thread both sides of the conversation matter.
        preset.rules = [
            rule for rule in preset.rules if "只保留用户输出一层" not in rule.name
        ]
    parts = apply_preset(
        history, preset, entries, trace=trace, raw_history=raw_history, phase="main"
    )
    if data.mode == "preview":
        row = (
            await session.get(TavernPreset, pid)
            if (pid := await active_id(session))
            else None
        )
        return {
            "preset": row.name if row else None,
            "eligible": len(entries),
            "included": included,
            "triggered": trace,
            "matches": len(trace),
            "characters": sum(len(m.content) for m in parts),
            "messages": [
                {
                    "role": m.role,
                    "content": m.content,
                    "source": (m.metadata or {}).get("part"),
                }
                for m in parts
            ],
        }
    if not data.model_id:
        raise HTTPException(422, "Select a model first")
    config = to_client_model_config(await _resolve_model_config(session, data.model_id))
    if preset:
        config.update(preset.overrides())
    model = create_chat_model(ModelConfig(**config))
    task = _TASKS[data.mode]
    if data.mode == "companion" and data.persona.strip():
        task += "\n本次陪聊人设与要求：" + data.persona.strip()
    if data.mode in ("companion", "memory") and data.memory.strip():
        task += "\n此前独立陪聊的记忆：\n" + data.memory.strip()
    parts.append(ContextMessage("user", task))
    response = await model.ainvoke(to_langchain_messages(parts))
    return {"content": extract_text_content(response.content)}


class StateEdit(BaseModel, extra="forbid"):
    anchor: str
    state: dict | None


async def _status_rows(session, project_id, session_id, *, include_user=False):
    from app.agent_runtime.persistence.model import AgentRunMessage as Row

    statement = (
        select(Row)
        .where(
            col(Row.project_id) == project_id,
            col(Row.session_id) == session_id,
            col(Row.role).in_(["assistant", "user"] if include_user else ["assistant"]),
            col(Row.message_type) == "message",
            col(Row.llm_visibility) == "visible",
            col(Row.status) == "complete",
            col(Row.display_channel) != "hidden",
            (col(Row.tool_calls).is_(None) | (col(Row.tool_calls) == "[]")),
        )
        .order_by(col(Row.seq))
    )
    return list(await session.scalars(statement))


@router.get("/state/{project_id}/{session_id}")
async def current_state(
    project_id: str, session_id: str, session: Session, anchor: str | None = None
) -> dict:
    from app.agent_runtime.context.eclipse import replay
    from app.agent_runtime.persistence.loader import _message_metadata

    rows = await _status_rows(session, project_id, session_id)
    if anchor is not None:
        index = next((i for i, row in enumerate(rows) if row.id == anchor), None)
        if index is None:
            raise HTTPException(404, "Unknown conversation message")
        rows = rows[: index + 1]
    return {
        "anchor": rows[-1].id if rows else None,
        "modified": bool(rows and "eclipse_state" in _message_metadata(rows[-1])),
        "state": replay(
            _message_metadata(row).get("eclipse_state", row.content) for row in rows
        ),
    }


@router.put("/state/{project_id}/{session_id}")
async def edit_state(
    project_id: str, session_id: str, data: StateEdit, session: Session
) -> dict:
    import json
    from app.agent_runtime.context.eclipse import validate_state
    from app.agent_runtime.persistence.loader import _message_metadata

    await require_agent_settings_unlocked(session)
    rows = await _status_rows(session, project_id, session_id)
    if not rows or rows[-1].id != data.anchor:
        raise HTTPException(409, "Reload conversation before editing state")
    row = rows[-1]
    metadata = _message_metadata(row)
    if data.state is None:
        metadata.pop("eclipse_state", None)
    else:
        try:
            validate_state(data.state)
        except (ValueError, OverflowError, RecursionError):
            raise HTTPException(422, "Invalid Eclipse state") from None
        metadata["eclipse_state"] = data.state
    row.message_metadata = json.dumps(metadata, ensure_ascii=False)
    await session.flush()
    return await current_state(project_id, session_id, session)
