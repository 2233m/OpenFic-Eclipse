# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import json

from app.agent_runtime.context.tavern import apply_preset
from app.agent_runtime.context.types import ContextMessage
from app.storage.services.tavern_presets import Preset
from app.storage.services.world_books import Activation, load_project_entries


async def test_independent_book_import_and_toggle(client, session):
    project = (await client.post("/api/v1/projects", data={"title": "books"})).json()[
        "id"
    ]
    world = (await client.get(f"/api/v1/projects/{project}/world-info")).json()["id"]
    url = f"/api/v1/world-info/{world}"
    content = {
        "entries": {
            "0": {"comment": "same", "content": "on", "constant": True},
            "1": {
                "comment": "same",
                "content": "off",
                "disable": True,
                "constant": True,
            },
            "2": {
                "comment": "keywords",
                "content": "match",
                "key": ["red"],
                "keysecondary": ["blue"],
                "position": 1,
            },
        }
    }
    for _ in range(2):
        res = await client.post(
            url + "/entries/import-stream?mode=book",
            files={"file": ("demo.json", json.dumps(content), "application/json")},
        )
        assert '"type": "complete"' in res.text
    library = (await client.get(url + "/entries")).json()
    assert library["total"] == 6
    assert len(set(e["name"] for e in library["items"])) == 6
    assert [b["name"] for b in library["books"]] == ["demo", "demo (1)"]
    first, second = library["books"]
    assert len(await load_project_entries(session, project)) == 4
    for enabled in [False, True]:
        response = await client.put(
            url + "/books/" + first["id"], json={"enabled": enabled}
        )
        assert response.json()["enabled"] == enabled
        entries = await load_project_entries(session, project)
        assert len(entries) == (4 if enabled else 2)
        assert all(text != "off" for rule, text in entries)
        assert all(
            rule.secondary == ["blue"] for rule, text in entries if text == "match"
        )
    assert (
        await client.put(
            "/api/v1/world-info/missing/books/" + second["id"], json={"enabled": False}
        )
    ).status_code == 404
    assert not await load_project_entries(session, "another")
    new = (
        await client.post(
            url + "/entries", json={"name": "extra", "book_id": second["id"]}
        )
    ).json()
    assert new["book_id"] == second["id"] and new["activation"]["constant"]


def test_random_recursion_injection_and_stable_rebuild():
    preset = Preset.model_validate(
        {
            "prompts": [
                {"identifier": "main", "name": "main", "content": "intro"},
                {
                    "identifier": "worldInfoAfter",
                    "name": "world",
                    "content": "{{worldInfoAfter}}",
                },
                {"identifier": "chatHistory", "name": "history"},
                {
                    "identifier": "post",
                    "name": "post",
                    "content": "{{LastUserMessage}} {{roll 1d100}} {{lastGenerationType}}",
                },
            ]
        }
    )
    entries = [
        (Activation(keys=["red"], position=1), "red details"),
        (Activation(keys=["blue"], position=1), "blue details"),
        (Activation(keys=["red", "blue"], exclude_recursion=True), "no recursion"),
        (
            Activation(constant=True, position=4, depth=0, role=1),
            "{{random::red::blue}}",
        ),
        (Activation(constant=True, probability=0), "never"),
    ]
    parts = [ContextMessage("user", "go", metadata={"part": "history"})]
    for seed in range(10):
        out = apply_preset(parts, preset, entries, seed=seed)
        assert out == apply_preset(parts, preset, entries, seed=seed)
        intro, details, user, choice, post = out
        assert intro.content == "intro" and user.content == "go"
        assert choice.role == "user" and choice.content in ("red", "blue")
        assert details.content == choice.content + " details"
        assert post.content.startswith("go ") and post.content.endswith(" normal")
        assert 1 <= int(post.content.split()[1]) <= 100


def test_book_without_preset_and_disabled_slot():
    parts = [ContextMessage("user", "the gate", metadata={"part": "history"})]
    entries = [(Activation(keys=["gate"], secondary=["THE"], logic=3), "road")]
    assert apply_preset(parts, None, entries)[0].content == "road"
    preset = Preset.model_validate(
        {
            "prompts": [
                {
                    "identifier": "worldInfoBefore",
                    "name": "world",
                    "enabled": False,
                    "content": "{{worldInfoBefore}}",
                },
                {"identifier": "chatHistory", "name": "history"},
            ]
        }
    )
    assert apply_preset(parts, preset, entries) == parts
