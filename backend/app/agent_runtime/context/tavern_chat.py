# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Conversation adapters for plugin models and already-built chat messages."""

import random
from collections.abc import AsyncIterator, Iterator
from typing import Any, cast

from langchain_core.messages import (
    AIMessage,
    BaseMessage,
    HumanMessage,
    ToolMessage,
    convert_to_messages,
)
from langchain_core.runnables import Runnable, RunnableConfig

from app.agent_runtime.content_blocks import extract_text_content
from app.agent_runtime.context.processors.to_langchain import to_langchain_messages
from app.agent_runtime.context.tavern import apply_preset
from app.agent_runtime.context.types import ContextMessage
from app.storage.services.tavern_presets import Preset, load_active_preset
from app.storage.services.world_books import Activation, load_project_entries


def prepare_chat(
    messages: list[BaseMessage],
    preset: Preset | None,
    entries: list[tuple[Activation, str]] | None,
    *,
    seed: int | None = None,
    phase: str = "",
) -> list[BaseMessage]:
    if not preset and not entries:
        return messages
    parts = []
    for index, m in enumerate(messages):
        metadata = dict(m.response_metadata.get("openfic_context") or {})
        # A custom workflow can pass through an already assembled prompt.
        if metadata.get("part") in ("tavern_preset", "world_book"):
            return messages
        role = (
            "user"
            if isinstance(m, HumanMessage)
            else "assistant"
            if isinstance(m, AIMessage)
            else "tool"
            if isinstance(m, ToolMessage)
            else "system"
        )
        metadata.setdefault("part", "history" if role != "system" else "system_prompt")
        metadata["_source_index"] = index
        if not isinstance(m.content, str):
            # Treat multimodal messages as indivisible. Scan their text only.
            metadata["part"] = "runtime"
        parts.append(
            ContextMessage(
                cast(Any, role),
                extract_text_content(m.content),
                metadata=metadata,
                tool_calls=getattr(m, "tool_calls", None),
            )
        )
    result = []
    raw_history = [
        {
            "role": part.role,
            "content": part.content,
            "tool_calls": part.tool_calls,
            "eclipse_state": m.response_metadata.get(
                "openfic_eclipse_state", part.content
            ),
        }
        for part, m in zip(parts, messages)
        if (part.metadata or {}).get("part") == "history"
    ]
    for part in apply_preset(
        parts, preset, entries, seed=seed, phase=phase, raw_history=raw_history
    ):
        index = (part.metadata or {}).get("_source_index")
        if index is None:
            result.extend(to_langchain_messages([part]))
        else:
            original = messages[index]
            if isinstance(original.content, str) and part.content != original.content:
                original = original.model_copy(update={"content": part.content})
            result.append(original)
    return result


class TavernChat(Runnable):
    """Apply immediately before model IO. Plugin checkpoints keep the original history."""

    def __init__(self, model, preset, entries):
        self.model = model
        self.preset = preset
        self.entries = entries
        self.seed = random.getrandbits(64)

    def prepare(self, value):
        if isinstance(value, str):
            value = [HumanMessage(content=value)]
        return prepare_chat(
            convert_to_messages(value), self.preset, self.entries, seed=self.seed
        )

    def bind_tools(self, *args, **kwargs):
        return TavernChat(
            self.model.bind_tools(*args, **kwargs), self.preset, self.entries
        )

    def with_structured_output(self, *args, **kwargs):
        return TavernChat(
            self.model.with_structured_output(*args, **kwargs),
            self.preset,
            self.entries,
        )

    def invoke(self, input, config: RunnableConfig | None = None, **kwargs):
        return self.model.invoke(self.prepare(input), config=config, **kwargs)

    async def ainvoke(self, input, config: RunnableConfig | None = None, **kwargs):
        return await self.model.ainvoke(self.prepare(input), config=config, **kwargs)

    def stream(self, input, config: RunnableConfig | None = None, **kwargs) -> Iterator:
        yield from self.model.stream(self.prepare(input), config=config, **kwargs)

    async def astream(
        self, input, config: RunnableConfig | None = None, **kwargs
    ) -> AsyncIterator:
        async for item in self.model.astream(
            self.prepare(input), config=config, **kwargs
        ):
            yield item


def wrap_chat(model, preset, entries):
    if isinstance(model, TavernChat) or not (preset or entries):
        return model
    return TavernChat(model, preset, entries)


async def load_chat(session, project_id):
    if session is None:
        return None, []
    preset = await load_active_preset(session)
    books = await load_project_entries(session, project_id) if project_id else []
    return preset, books
