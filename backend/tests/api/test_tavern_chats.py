# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch

import pytest
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage
from langchain_core.runnables import RunnableLambda

from app.agent_runtime.context.tavern import apply_preset
from app.agent_runtime.context.tavern_chat import prepare_chat, wrap_chat
from app.agent_runtime.context.types import ContextMessage
from app.agent_runtime.graph.react_agent import create_react_agent
from app.agent_runtime.types import ReactAgentConfig, TerminationCondition
from app.storage.services.tavern_presets import Preset
from app.storage.services.world_books import Activation

ROOT = "/api/v1/tavern-presets"
MODEL = {
    "provider_type": "openai",
    "base_url": "",
    "api_key": "test",
    "model_id": "fake",
    "max_context_tokens": 60000,
}


def preset(**kwargs):
    return Preset.model_validate(
        {
            "prompts": [
                {"identifier": "main", "name": "main", "content": "global-{{user}}"},
                {"name": "history", "identifier": "chatHistory"},
            ],
            "sampling": {"temperature": 0.3},
            **kwargs,
        }
    )


async def setup(client):
    ids = []
    for city in ["LON", "ROM"]:
        pid = (await client.post("/api/v1/projects", data={"title": city})).json()["id"]
        wid = (await client.get(f"/api/v1/projects/{pid}/world-info")).json()["id"]
        r = await client.post(
            f"/api/v1/world-info/{wid}/entries",
            json={"name": "capital", "content": city},
        )
        assert r.is_success
        ids.append(pid)
    selection = (
        await client.post(
            ROOT, json={"name": "global", "preset": preset().model_dump()}
        )
    ).json()["id"]
    await client.put(ROOT + "/active", json={"active_id": selection})
    return ids


async def test_workbench_and_plugins_per_project(client, session):
    from app.plugins.services import PluginModels

    for pid, expected, other in zip(
        await setup(client), ["LON", "ROM"], ["ROM", "LON"]
    ):
        msg = [{"role": "user", "content": "hello"}]

        def verify(values):
            assert values.count("global-作者") == values.count(expected) == 1
            assert other not in values

        res = await client.post(
            ROOT + "/chat/workbench", json={"project_id": pid, "messages": msg}
        )
        assert res.json()["matches"] == 1
        verify([m["content"] for m in res.json()["messages"]])
        inputs = []

        def mock_model(messages):
            inputs.append([m.content for m in messages])
            return AIMessage(content="done")

        context = SimpleNamespace(
            _private_runtime={"project_id": pid, "model_config": MODEL},
            data=SimpleNamespace(_session=session),
            require=lambda _: None,
        )
        with (
            patch(
                "app.models.clients.model_factory.create_chat_model",
                return_value=RunnableLambda(mock_model),
            ) as factory,
            patch(
                "app.api.routers.agent_runtime._resolve_model_config",
                AsyncMock(return_value=MODEL),
            ),
        ):
            await PluginModels(context).complete(msg)
            for mode in (
                "companion",
                "memory",
                "rewrite",
                "persona",
                "outline",
                "summary",
                "character",
            ):
                res = await client.post(
                    ROOT + "/chat/workbench",
                    json={
                        "mode": mode,
                        "model_id": "fake",
                        "project_id": pid,
                        "messages": msg,
                        "persona": "test-companion",
                        "memory": "remember-me",
                    },
                )
                assert res.json()["content"] == "done"
                assert ("test-companion" in inputs[-1][-1]) == (mode == "companion")
                assert ("remember-me" in inputs[-1][-1]) == (
                    mode in ("companion", "memory")
                )
            assert len(inputs) == 8
            for values in inputs:
                verify(values)
            assert factory.call_args.args[0].temperature == 0.3


async def test_subagent_uses_own_project_and_global_sampling(client, session):
    from app.agent_runtime.runner.subagent_runner import SubagentRunner

    ids = await setup(client)
    for pid, expected in zip(ids, ["LON", "ROM"]):
        runner = SubagentRunner(
            session_factory=Mock(), model_config=MODEL, project_id=pid
        )
        with (
            patch(
                "app.agent_runtime.runner.subagent_runner._open_session",
                AsyncMock(return_value=session),
            ),
            patch(
                "app.agent_runtime.runner.subagent_runner._close_session", AsyncMock()
            ),
            patch(
                "app.agent_runtime.runner.subagent_runner._resolve_agent_model_config",
                AsyncMock(return_value=MODEL),
            ),
            patch.object(runner, "_build_tools", AsyncMock(return_value=[])),
            patch(
                "app.agent_runtime.runner.subagent_runner.create_chat_model"
            ) as factory,
            patch(
                "app.agent_runtime.runner.subagent_runner.get_checkpointer",
                AsyncMock(return_value=None),
            ),
            patch(
                "app.agent_runtime.graph.react_agent._invoke_model",
                AsyncMock(return_value=AIMessage(content="ok")),
            ) as invoke,
        ):
            graph, _ = await runner._build_graph(
                SimpleNamespace(agent_key="explore", child_thread_id="child"),
                SimpleNamespace(model_id=None, reasoning_effort=None),
                {},
            )
            await graph.ainvoke(
                {"messages": [HumanMessage(content="hello")], "iteration_count": 0}
            )
            assert [m.content for m in invoke.await_args.args[1]] == [
                expected,
                "global-作者",
                "hello",
            ]
            assert factory.call_args.args[0].temperature == 0.3


async def test_custom_chat_stream_keeps_tools_and_attachments():
    entries = [(Activation(constant=True), "book")]
    p = preset()
    tool = ToolMessage(content="ok", tool_call_id="a")
    image = HumanMessage(
        content=[
            {"type": "text", "text": "go"},
            {"type": "image_url", "image_url": {"url": "local"}},
        ]
    )
    original = [
        image,
        AIMessage(content="", tool_calls=[{"name": "read", "id": "a", "args": {}}]),
        tool,
    ]
    result = prepare_chat(original, p, entries)
    assert result[-3:] == original and result[1].content == "global-作者"
    assert prepare_chat(result, p, entries) == result
    wrapped = wrap_chat(RunnableLambda(lambda values: values[0].content), p, entries)
    assert [s async for s in wrapped.astream(original)] == ["book"]


@pytest.mark.parametrize("limit,expected", [(0, 1), (1, 2), (2, 3)])
async def test_continuation_limit(limit, expected):
    agent = ReactAgentConfig(
        "build",
        [],
        TerminationCondition("no_tool_call"),
        tavern_preset=preset(continue_limit=limit),
        world_entries=[(Activation(constant=True), "book")],
    )
    graph = create_react_agent(agent, model=Mock())
    with patch(
        "app.agent_runtime.graph.react_agent._invoke_model",
        AsyncMock(side_effect=[AIMessage(content="<content>text") for _ in range(4)]),
    ) as invoke:
        await graph.ainvoke(
            {"messages": [HumanMessage(content="go")], "iteration_count": 0}
        )
        assert invoke.await_count == expected
        for call in invoke.await_args_list:
            rows = [m.content for m in call.args[1]]
            assert rows.count("book") == rows.count("global-作者") == 1


def test_prefix_recall_redaction_and_outlets():
    config = preset(
        prefix_cache=True, recall=1, history_window=1, replacements={"real": "anon"}
    )
    config.prompts[0].content = "{{outlet::map}}"
    entries = [
        (Activation(constant=True, position=7, outlet="map"), "atlas"),
        (Activation(keys=["go"]), "location"),
    ]
    parts = [
        ContextMessage(
            "assistant",
            f"<outline_record>{city}</outline_record>",
            metadata={"part": "history"},
        )
        for city in ["Rome", "Paris", "Madrid", "Tokyo"]
    ]
    parts.append(ContextMessage("user", "real go rome", metadata={"part": "history"}))
    out = apply_preset(parts, config, entries)
    text = " ".join(m.content for m in out)
    assert out[0].content == "atlas" and out[-1].content == "location"
    assert "anon" in text and "Paris" not in text and "Rome" in text
    assert parts[-1].content.startswith("real")


async def test_edit_and_rollback_state(client, session):
    from app.storage.models.task import Task
    from app.agent_runtime.persistence.model import AgentRunMessage
    from app.agent_runtime.persistence.loader import load_history
    from app.agent_runtime.graph.react_agent import _to_history_dict

    pid, other = await setup(client)
    task = Task(project_id=pid, title="story", mode="agent")
    session.add(task)
    await session.flush()
    rows = []
    for index, city in enumerate(["Rome", "Paris"]):
        row = AgentRunMessage(
            project_id=pid,
            task_id=task.id,
            session_id="test-state",
            seq=index,
            role="assistant",
            status="complete",
            content='<RyUniUpdate><JSONPatch>[{"op":"add","path":"/世界/地点","value":"'
            + city
            + '"}]</JSONPatch></RyUniUpdate>',
        )
        session.add(row)
        rows.append(row)
    await session.flush()
    url = ROOT + "/state/" + pid + "/test-state"
    assert (await client.get(url)).json()["state"]["世界"]["地点"] == "Paris"
    assert (await client.get(url.replace(pid, other))).json()["anchor"] is None
    preview = {
        "project_id": pid,
        "preview_session_id": "test-state",
        "messages": [{"role": "user", "content": "go"}],
    }
    path = ROOT + "/chat/workbench"
    result = (await client.post(path, json=preview)).json()
    assert result["included"] == 2 and result["triggered"] == ["LON"]
    assert (await client.post(path, json={**preview, "project_id": other})).json()[
        "included"
    ] == 0
    assert (
        await client.post(path, json={**preview, "mode": "companion"})
    ).status_code == 422
    payload = {"anchor": rows[-1].id, "state": {"世界": {"地点": "London"}}}
    assert (
        await client.put(url, json={**payload, "state": {"角色": []}})
    ).status_code == 422
    assert (
        await client.put(url, json={**payload, "anchor": rows[0].id})
    ).status_code == 409
    assert (await client.put(url, json=payload)).json()["state"] == payload["state"]
    assert (await client.get(url, params={"anchor": rows[0].id})).json()["state"][
        "世界"
    ]["地点"] == "Rome"
    assert (await client.get(url, params={"anchor": rows[-1].id})).json()[
        "state"
    ] == payload["state"]
    assert (await client.get(url, params={"anchor": "missing"})).status_code == 404
    history = await load_history(session, "test-state")
    assert _to_history_dict(history[-1])["eclipse_state"] == payload["state"]
    assert "Paris" in history[-1].content
    await session.delete(rows[-1])
    await session.flush()
    assert (await client.get(url)).json()["state"]["世界"]["地点"] == "Rome"


async def test_tool_delivery_and_event():
    from app.agent_runtime.context.tavern_turn import TRANSPORT_TAG
    from app.agent_runtime.runner.event_translator import EventTranslator

    p = preset()
    p.prompts[0].identifier = "ry-transport-tool"
    reply = AIMessage(
        content="",
        tool_calls=[
            {"name": "riyue_content", "id": "deliver", "args": {"content": "a story"}}
        ],
    )
    translator = EventTranslator("chat")
    event = translator.translate(
        {
            "event": "on_chat_model_end",
            "tags": [TRANSPORT_TAG],
            "run_id": "r",
            "data": {"output": reply},
        }
    )
    assert event["name"] == "agent:token" and event["data"]["content"] == "a story"
    graph = create_react_agent(
        ReactAgentConfig(
            "build", [], TerminationCondition("no_tool_call"), tavern_preset=p
        ),
        model=Mock(),
    )
    with patch(
        "app.agent_runtime.graph.react_agent._invoke_model",
        AsyncMock(return_value=reply),
    ):
        out = await graph.ainvoke(
            {"messages": [HumanMessage(content="go")], "iteration_count": 0}
        )
        assert out["messages"][-1].content == "a story"
        assert not out["messages"][-1].tool_calls


def test_activation_group_and_cooldown():
    from app.agent_runtime.context.tavern import activated_entries
    import random

    rules = [
        (Activation(keys=["day"], scan=1, group="g", group_weight=0), "rare"),
        (Activation(keys=["day"], scan=1, group="g", sticky=2, cooldown=1), "common"),
    ]
    for i, expected in enumerate([["common"], ["common"], [], ["common"]]):
        result = activated_entries(
            rules, ["day", "night", "day", "day"][: i + 1], random.Random(0)
        )
        assert [text for _, text in result] == expected


def test_compaction_survives_user_history_filter_and_keyword_regex():
    p = preset(
        rules=[
            {
                "name": "old",
                "enabled": True,
                "placement": [1],
                "target": "history",
                "pattern": "/.*/g",
                "replacement": "",
                "min_depth": 1,
            }
        ]
    )
    messages = [
        ContextMessage(
            "user", "old", metadata={"part": "history", "compaction_id": "c"}
        ),
        ContextMessage("user", "At the Gate", metadata={"part": "history"}),
    ]
    result = apply_preset(messages, p, [(Activation(keys=["/gate$/i"]), "road")])
    assert [m.content for m in result] == ["road", "global-作者", "old", "At the Gate"]
