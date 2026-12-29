# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Eclipse 5: reconstruct turn-local state and render verified templates only."""

import hashlib
import json
import math
import re
from copy import deepcopy
from functools import lru_cache

import quickjs
from loguru import logger

from app.agent_runtime.context.eclipse_state import normalize
from app.storage.services.tavern_presets import TEMPLATES

_TAG = re.compile(
    r"<(RyUniUpdate|UpdateVariable)\b[^>]*>|</(RyUniUpdate|UpdateVariable)\s*>", re.I
)
_PATCH = re.compile(r"<JSONPatch\s*>(.*?)</JSONPatch\s*>", re.I | re.S)
_FORBIDDEN = {
    "__proto__",
    "prototype",
    "constructor",
    "玩家开关",
    "启用NSFW",
    "隐藏年龄",
    "审核护盾",
}


def _allowed(key: str) -> bool:
    return bool(key) and not key.startswith("_") and key not in _FORBIDDEN


def _validate(value, depth=0):
    if depth > 24:
        raise ValueError
    if isinstance(value, dict):
        for k, v in value.items():
            if not _allowed(k):
                raise ValueError
            _validate(v, depth + 1)
    if isinstance(value, list):
        for v in value:
            _validate(v, depth + 1)
    if isinstance(value, float) and not math.isfinite(value):
        raise ValueError


def _apply(data: dict, patch: dict):
    op, path = patch["op"], patch["path"]
    if not isinstance(path, str) or not path.startswith("/") or len(path) > 1024:
        raise ValueError
    keys = [k.replace("~1", "/").replace("~0", "~") for k in path[1:].split("/")]
    if keys[:2] == ["ry_uni_status", "data"]:
        keys = keys[2:]
    elif keys[0] == "stat_data":
        keys = keys[1:]
    if not 1 <= len(keys) <= 24 or not all(map(_allowed, keys)):
        raise ValueError
    target = data
    for key, nxt in zip(keys, keys[1:]):
        if isinstance(target, dict):
            if op != "remove":
                target.setdefault(
                    key,
                    []
                    if nxt == "-" or (nxt.isdecimal() and key not in ("角色", "物品栏"))
                    else {},
                )
            target = target[key]
        elif isinstance(target, list) and key.isdecimal():
            target = target[int(key)]
        else:
            raise ValueError
    key = keys[-1]
    if isinstance(target, list):
        if key != "-" and not key.isdecimal():
            raise ValueError
        index = len(target) if key == "-" else int(key)
        if index > len(target):
            raise ValueError
        if op in ("insert", "add"):
            target.insert(index, patch["value"])
            return
        key = index
    elif not isinstance(target, dict):
        raise ValueError
    if op == "remove":
        del target[key]
    elif op in ("replace", "insert", "add"):
        target[key] = patch["value"]
    elif op == "delta":
        old = target.get(key, 0) if isinstance(target, dict) else target[key]
        value = patch["value"]
        if type(old) not in (int, float) or type(value) not in (int, float):
            raise ValueError
        target[key] = old + value
    else:
        raise ValueError


def validate_state(data):
    if not isinstance(data, dict):
        raise ValueError
    _validate(data)
    for key in ("世界", "主角", "角色"):
        if key in data and not isinstance(data[key], dict):
            raise ValueError
    world = data.get("世界", {})
    if "当前时间" in world and not isinstance(world["当前时间"], str):
        raise ValueError
    if any(not isinstance(person, dict) for person in data.get("角色", {}).values()):
        raise ValueError
    normalize(data)
    if len(json.dumps(data, ensure_ascii=False, allow_nan=False).encode()) > 768000:
        raise ValueError


def replay(updates) -> dict:
    """Replay assistant-only patches before compaction. Each block is atomic."""
    data = {}
    budget = 4_000_000
    for text in updates:
        # Trusted snapshots are stored separately from the model's raw text.
        if isinstance(text, dict):
            try:
                snapshot = deepcopy(text)
                validate_state(snapshot)
                data = snapshot
            except (ValueError, OverflowError, RecursionError):
                pass
            continue
        if not isinstance(text, str) or len(text) > 1_000_000:
            continue
        start = None
        for tag in _TAG.finditer(text):
            if tag[1]:
                start = tag
                continue
            if not start or start[1].lower() != tag[2].lower():
                continue
            block = text[start.end() : tag.start()]
            start = None
            budget -= len(block)
            if budget < 0:
                return data
            if len(block) > 128_000:
                continue
            match = _PATCH.search(block)
            if not match:
                continue
            try:
                raw = re.sub(
                    r"^\s*```(?:json)?\s*|\s*```\s*$", "", match[1], flags=re.I
                )
                # Strip trailing commas only outside quoted strings. Never
                # infer missing paths, values or closing brackets.
                raw = re.sub(
                    r'"(?:[^"\\]|\\.)*"|,(?=\s*[\]}])',
                    lambda m: "" if m[0] == "," else m[0],
                    raw,
                )
                ops = json.loads(raw)
                if not isinstance(ops, list) or not 1 <= len(ops) <= 256:
                    continue
                candidate = deepcopy(data)
                for op in ops:
                    _apply(candidate, op)
                validate_state(candidate)
                data = candidate
            except (
                KeyError,
                TypeError,
                IndexError,
                ValueError,
                OverflowError,
                RecursionError,
            ):
                continue
    return data


@lru_cache(maxsize=24)
def _compile(identifier: str, source: str) -> str:
    if hashlib.sha256(source.encode()).hexdigest() != TEMPLATES.get(identifier):
        raise ValueError("Unrecognized Eclipse template")
    code = ["(function(){let out='';"]
    cursor = 0
    for m in re.finditer(r"<%([_=-]?)(.*?)([_-]?)%>", source, re.S):
        literal = source[cursor : m.start()]
        if m[1] == "_":
            literal = literal.rstrip(" \t")
        code.append("out+=" + json.dumps(literal) + ";")
        if m[1] in ("=", "-"):
            code.append("out+=String((" + m[2] + ")??'');")
        else:
            code.append(m[2])
        cursor = m.end()
        if m[3] == "_":
            cursor = len(source) - len(source[cursor:].lstrip(" \t"))
        elif m[3] == "-" and source[cursor : cursor + 1] == "\n":
            cursor += 1
    code.append("return out+" + json.dumps(source[cursor:]) + ";})()")
    return "\n".join(code)


def render(
    identifier: str,
    source: str,
    data: dict,
    variables: dict,
    user: str,
    last_user: str,
    *,
    extra: bool = False,
) -> str:
    # Templates receive data via JSON.parse after compilation. Never expand
    # macros into JavaScript source, even for a verified template.
    compiled = _compile(identifier, source)
    ctx = quickjs.Context()
    ctx.set("isExtraModel", extra)
    ctx.set_memory_limit(32 * 1024 * 1024)
    ctx.set_time_limit(0.12)
    ctx.set_max_stack_size(512 * 1024)
    ctx.set(
        "input",
        json.dumps([data, variables, user, last_user[-64000:]], ensure_ascii=False),
    )
    try:
        return ctx.eval(
            """
        const [_ryUniData, variables, userName, last] = JSON.parse(input);

        const getvar=(key,opts={})=>{
            const roots={ry_uni_status:{data:_ryUniData},stat_data:_ryUniData,...variables};
            return key.split('.').reduce((v,k)=>v && Object.hasOwn(v,k) ? v[k] : undefined,roots) ?? opts.defaults;
        };
        const getMessageVar=getvar;
        const chat=[{is_user:true,mes:last,message:last}], lastMessageId=0;
        const getChatMessages=()=>chat;
    """
            + compiled
        )
    except quickjs.JSException:
        # Badly typed model data must not break subsequent turns. Never log the
        # interpreter error, which can include prompt or conversation content.
        logger.warning("Could not render Eclipse template {}", identifier)
        return ""
