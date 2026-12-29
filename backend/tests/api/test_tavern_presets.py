# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from langchain_core.messages import AIMessage

from app.agent_runtime.context.tavern import apply_preset
from app.agent_runtime.context.types import ContextMessage
from app.agent_runtime.graph.orchestrator.graph import primary_node
from app.storage.services.tavern_presets import Preset, load_active_preset

PATH = "/api/v1/tavern-presets"


def prompt(identifier, content="", **kwargs):
    return {"name": identifier, "identifier": identifier, "content": content, **kwargs}


def example():
    return {
        "name": "Test",
        "preset": {
            "prompts": [
                prompt("main", "{{char}} writes for {{User}}"),
                prompt("off", "not included", enabled=False),
                prompt("chatHistory"),
                prompt("post", "after", role="user"),
            ],
            "sampling": {"temperature": 0, "max_tokens": 500},
            "char": "Sam",
            "user": "Alex",
        },
    }


async def test_preset_lifecycle(client: AsyncClient, session):
    data = example()
    created = await client.post(PATH, json=data)
    assert created.status_code == 201
    preset_id = created.json()["id"]
    url = f"{PATH}/{preset_id}"
    assert (await client.get(PATH)).json() == {
        "items": [{"name": "Test", "id": preset_id}],
        "active_id": None,
    }
    assert await load_active_preset(session) is None
    assert (
        await client.put(PATH + "/active", json={"active_id": preset_id})
    ).status_code == 204
    assert (await load_active_preset(session)).overrides() == data["preset"]["sampling"]
    detail = (await client.get(url)).json()
    detail["preset"]["use_sampling"] = False
    detail["name"] = "Renamed"
    assert (await client.put(url, json=detail)).status_code == 204
    assert (await load_active_preset(session)).overrides() == {}
    assert (await client.get(url)).json() == detail
    assert (
        await client.put(PATH + "/active", json={"active_id": "missing"})
    ).status_code == 404
    assert (await client.get(PATH)).json()["active_id"] == preset_id
    assert (await client.delete(url)).status_code == 204
    assert (await client.get(PATH)).json() == {"items": [], "active_id": None}
    assert (await client.get(url)).status_code == 404


@pytest.mark.parametrize(
    "invalid",
    [
        {"sampling": {"api_key": "bad"}},
        {"sampling": {"temperature": 3}},
        {"prompts": [prompt("chatHistory")]},
        {"prompts": [prompt("main", "x"), prompt("main", "y"), prompt("chatHistory")]},
        {"prompts": [prompt("main", "x", role="tool"), prompt("chatHistory")]},
    ],
)
async def test_reject_invalid_presets(client: AsyncClient, invalid):
    data = example()
    data["preset"].update(invalid)
    assert (await client.post(PATH, json=data)).status_code == 422
    assert (await client.get(PATH)).json()["items"] == []


async def test_session_lock(client: AsyncClient):
    with patch(
        "app.api.agent_settings_lock.has_active_agent_sessions", return_value=True
    ):
        assert (await client.post(PATH, json=example())).status_code == 409
        assert (
            await client.put(PATH + "/active", json={"active_id": None})
        ).status_code == 409


def test_depth_and_variables_preserve_tool_groups():
    history = {"part": "history"}
    parts = [
        ContextMessage("system", "builtin"),
        ContextMessage("user", "go", metadata=history),
        ContextMessage("assistant", "call", tool_calls=[{"id": "1"}], metadata=history),
        ContextMessage("tool", "result", tool_call_id="1", metadata=history),
    ]
    preset = Preset.model_validate(
        {
            "prompts": [
                prompt("main", "{{//comment}}{{setvar::tone::calm}}"),
                prompt("late", "second", depth=1, order=20),
                prompt("early", "{{getvar::tone}}", depth=1, order=10),
                prompt("end", "last", depth=0),
                prompt("chatHistory"),
                prompt("post", "post"),
            ]
        }
    )
    assert apply_preset(parts, None) is parts
    assert [p.content for p in apply_preset(parts, preset)] == [
        "builtin",
        "go",
        "calm",
        "second",
        "call",
        "result",
        "last",
        "post",
    ]
    assert len(parts) == 4


async def test_active_preset_reaches_primary_model_only_while_enabled(
    client: AsyncClient, session
):
    preset_id = (await client.post(PATH, json=example())).json()["id"]
    model = dict(
        provider_type="openai",
        model_id="test",
        base_url="",
        api_key="test",
        max_context_tokens=8000,
        temperature=0.6,
    )
    config = {"configurable": {"db_session": session, "model_config": model}}
    state = {
        "session_id": "test",
        "agent_key": "build",
        "model_config": model,
        "messages": [],
        "user_request": "hello",
    }
    for selected in [preset_id, None]:
        await client.put(PATH + "/active", json={"active_id": selected})
        with (
            patch(
                "app.agent_runtime.graph.orchestrator.graph.create_chat_model"
            ) as factory,
            patch(
                "app.agent_runtime.graph.orchestrator.graph._primary_tool_names",
                return_value=[],
            ),
            patch(
                "app.agent_runtime.graph.orchestrator.graph._primary_build_hooks",
                return_value=[],
            ),
            patch(
                "app.agent_runtime.graph.react_agent._invoke_model",
                AsyncMock(return_value=AIMessage(content="done")),
            ) as invoke,
        ):
            await primary_node(state, config)
        sent = invoke.await_args.args[1]
        if selected:
            assert [(m.type, m.content) for m in sent[-3:]] == [
                ("system", "Sam writes for Alex"),
                ("human", "hello"),
                ("human", "after"),
            ]
            assert factory.call_args.args[0].temperature == 0
            assert factory.call_args.args[0].max_tokens == 500
        else:
            assert sent[-1].content == "hello"
            assert "Sam writes for Alex" not in [m.content for m in sent]
            assert factory.call_args.args[0].temperature == 0.6
        assert "not included" not in [m.content for m in sent]
        assert model["temperature"] == 0.6
        assert not state["messages"]
