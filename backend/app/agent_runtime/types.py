# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
from dataclasses import dataclass
from typing import TYPE_CHECKING, Literal

from langchain_core.tools import BaseTool

if TYPE_CHECKING:
    from app.storage.services.tavern_presets import Preset
    from app.storage.services.world_books import Activation

DEFAULT_AGENT_MAX_ITERATIONS = 1000
DEFAULT_AGENT_RECURSION_LIMIT = 1000


@dataclass
class TerminationCondition:
    mode: Literal["tool_success", "no_tool_call"]
    tool_name: str | None = None


@dataclass
class ReactAgentConfig:
    name: str
    tools: list[BaseTool]
    termination: TerminationCondition
    max_iterations: int = DEFAULT_AGENT_MAX_ITERATIONS
    tavern_preset: "Preset | None" = None
    world_entries: "list[tuple[Activation, str]] | None" = None
