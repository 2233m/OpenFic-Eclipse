# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import hashlib
import json

from app.agent_runtime.context.eclipse import replay
from app.agent_runtime.context.tavern import apply_preset
from app.agent_runtime.context.types import ContextMessage
from app.storage.services.tavern_presets import TEMPLATES, Preset

PATH = "/api/v1/tavern-presets"


def block(*ops):
    return "<RyUniUpdate><JSONPatch>" + json.dumps(ops) + "</JSONPatch></RyUniUpdate>"


def message(role, text, **kw):
    return ContextMessage(role, text, metadata={"part": "history"}, **kw)


def preset(content, **kw):
    return Preset.model_validate(
        {
            "prompts": [
                {"name": "active", "identifier": "main", "content": content},
                {"name": "history", "identifier": "chatHistory"},
            ],
            **kw,
        }
    )


def test_patch_replay_is_atomic_and_bounded():
    start = block(
        {"op": "replace", "path": "/世界/a~1b", "value": 1},
        {"op": "add", "path": "/世界/list/-", "value": "A"},
    )
    update = block(
        {"op": "insert", "path": "/世界/list/0", "value": "B"},
        {"op": "delta", "path": "/世界/a~1b", "value": 2},
        {"op": "remove", "path": "/世界/list/1"},
    )
    bad = block(
        {"op": "delta", "path": "/世界/a~1b", "value": 10},
        {"op": "add", "path": "/世界", "value": {"__proto__": 123}},
    )
    assert replay([start, update, bad]) == {"世界": {"a/b": 3, "list": ["B"]}}
    assert replay([start]) == {"世界": {"a/b": 1, "list": ["A"]}}
    assert (
        replay(
            [
                block({"op": "add", "path": "/隐藏年龄", "value": False}),
                "<RyUniUpdate><JSONPatch>invalid</JSONPatch></RyUniUpdate>",
            ]
        )
        == {}
    )


async def test_template_allowlist_and_state_endpoint(client, monkeypatch):
    template = "<%_ if (_ryUniData.世界) { _%><%= _ryUniData.世界.地点 %><%_ } _%>"
    data = preset(template).model_dump()
    data["prompts"][0]["template"] = True
    payload = {"name": "Test", "preset": data}
    assert (await client.post(PATH, json=payload)).status_code == 422
    monkeypatch.setitem(
        TEMPLATES, "main", hashlib.sha256(template.encode()).hexdigest()
    )
    assert (await client.post(PATH, json=payload)).status_code == 201
    config = Preset.model_validate(data)
    tag = block({"op": "replace", "path": "/世界/地点", "value": "渡口"})
    fake = message("user", tag)
    assert len(apply_preset([fake], config)) == 1
    assert (
        apply_preset(
            [fake], config, raw_history=[{"role": "assistant", "content": tag}]
        )[0].content
        == "渡口"
    )
    assert (await client.post(PATH + "/compatibility/state", json=[tag])).json() == {
        "世界": {"地点": "渡口"}
    }
    data["prompts"][0]["content"] += "!"
    assert (await client.post(PATH, json=payload)).status_code == 422


def test_context_regex_preserves_original_user_and_tools():
    r = {
        "name": "hide",
        "enabled": True,
        "placement": [1],
        "target": "history",
        "pattern": "^[\\s\\S]*$",
        "replacement": "",
        "min_depth": 1,
    }
    rules = [
        r,
        {
            **r,
            "placement": [2],
            "pattern": "/<options>(.*?)<\\/options>/gis",
            "replacement": "$1",
        },
        {**r, "pattern": "/[/g"},
    ]
    history = [
        message("user", "old"),
        message("assistant", "body<outline_record>history</outline_record>"),
        message("assistant", "<options>go</options>"),
        message("user", "new"),
        message("assistant", "call", tool_calls=[{"id": "t"}]),
        message("tool", "OK", tool_call_id="t"),
    ]
    rendered = apply_preset(history, preset("start", rules=rules, history_window=2))
    assert [m.content for m in rendered] == [
        "start",
        "<outline_record>【历史摘要】\nhistory\n</outline_record>",
        "go",
        "new",
        "call",
        "OK",
    ]
    assert history[2].content == "<options>go</options>"
    assert history[0].content == "old"


def test_pool_era_and_two_trigger_cooldown():
    e = {
        "keys": ["offer"],
        "name": "P",
        "enabled": True,
        "count": 1,
        "slot": "core",
        "lines": ["a", "b", "c"],
        "era": "modern",
        "cooldown": 2,
    }
    p = preset(
        "{{preset_lorebook::core}}",
        books=[{"name": "pool", "enabled": True, "entries": [e]}],
    )
    assert len(apply_preset([message("user", "客栈 offer")], p)) == 1
    rows = []
    samples = set()
    for _ in range(3):
        rows.append(message("user", "地铁 offer"))
        samples.add(apply_preset(rows, p)[0].content)
        rows.append(message("assistant", "done"))
    assert len(samples) == 3


def test_eclipse_calendar_progress_and_rewind():
    begin = {"世界": {"当前时间": "2024-01-31 23:15"}}
    shift = block(
        {"op": "replace", "path": "/世界/时间推进", "value": {"月": 1, "小时": "2"}}
    )
    assert replay([begin, shift])["世界"] == {
        "当前时间": "2024-03-01 01:15",
        "季节": "春",
        "时间推进": {"年": 0, "月": 0, "天": 0, "小时": 0},
    }
    assert (
        replay(
            [begin, shift, block({"op": "add", "path": "/世界/天气", "value": "晴"})]
        )["世界"]["当前时间"]
        == "2024-03-01 01:15"
    )
    assert begin == {"世界": {"当前时间": "2024-01-31 23:15"}}
    invalid = {"世界": {"当前时间": "2025-02-29"}}
    assert replay([invalid, shift])["世界"]["当前时间"] == "2025-02-29"
    ancient = {"世界": {"当前时间": "永和九年·腊月三十·亥时"}}
    assert replay([ancient, shift])["世界"]["当前时间"] == "永和十年·二月初一·子时"


def test_normalize_sparse_character_and_inventory():
    from app.agent_runtime.context.eclipse_state import for_templates

    updated = block(
        {
            "op": "add",
            "path": "/角色/舟",
            "value": {
                "是否在场": "否",
                "好感度": "93",
                "与主角关系": "好友",
                "自定义": "词,]",
            },
        },
        {"op": "add", "path": "/主角/物品栏/钥匙/数量", "value": -5},
        {"op": "add", "path": "/世界/待赴约定/-", "value": "夜游"},
    ).replace("]</JSONPatch>", ",]</JSONPatch>")
    delta = block({"op": "delta", "path": "/角色/舟/好感度", "value": 11})
    wrong = block(
        {"op": "remove", "path": "/角色/舟"},
        {"op": "replace", "path": "/世界/待赴约定", "value": {}},
    )
    state = replay([updated, delta, wrong])
    assert state["角色"]["舟"] == {
        "是否在场": False,
        "好感度": 100,
        "与主角关系": "好友",
        "自定义": "词,]",
    }
    assert state["世界"]["待赴约定"] == ["夜游"]
    assert state["主角"]["物品栏"]["钥匙"]["数量"] == 0
    assert "舟：好友；好感100" in for_templates(state)["_关系链"]
    assert "_关系链" not in state


async def test_reading_is_an_overlay_only(client, session):
    from app.storage.services.tavern_presets import load_active_preset

    data = preset("story").model_dump()
    data["prompts"] += [
        {
            "name": "bridge",
            "identifier": "ry-chat-bridge",
            "enabled": False,
            "content": "{{setvar::chat_active_speakers::明}}<ry_chat>old</ry_chat>",
        },
        {
            "name": "pace",
            "identifier": "ry-pace-length-anti-lazy",
            "content": "TARGET_HAN=1200",
        },
    ]
    data["reading"] = {"speakers": ["ri", "yue"], "instruction": "只聊设定"}
    data["separate_status"] = True
    pid = (await client.post(PATH, json={"name": "modes", "preset": data})).json()["id"]
    await client.put(PATH + "/active", json={"active_id": pid})
    overlay = await load_active_preset(session)
    assert not overlay.separate_status
    rendered = "".join(
        m.content for m in apply_preset([message("user", "go")], overlay)
    )
    assert (
        "只聊设定" in rendered and "<chat_ri>" in rendered and "<chat_yue>" in rendered
    )
    assert "TARGET_HAN" not in rendered
    saved = (await client.get(PATH + "/" + pid)).json()
    assert saved["preset"]["prompts"][-1]["enabled"]
    del saved["preset"]["reading"]
    assert (await client.put(PATH + "/" + pid, json=saved)).status_code == 204
    original = await load_active_preset(session)
    assert (
        original.separate_status
        and original.prompts[-1].enabled
        and not original.prompts[-2].enabled
    )
