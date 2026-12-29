# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Render active books and a chat preset without modifying persisted history."""

import random
import re
from collections import defaultdict
from dataclasses import replace
from typing import Literal

from app.agent_runtime.context import eclipse, eclipse_state
from app.agent_runtime.context.tavern_regex import filter_history, match_keyword
from app.agent_runtime.context.types import ContextMessage
from app.storage.services.tavern_presets import Preset
from app.storage.services.world_books import Activation

_MACRO = re.compile(
    r"{{\s*(user|char|newline|noop|lastusermessage|lastgenerationtype|roll +\d{1,2}d\d{1,6}|"
    r"outlet::[^{}]+|worldinfobefore|worldinfoafter|preset_lorebook::(?:core|tail)|//[^{}]*+|(?:setvar|getvar)::[^{}]*+)\s*}}",
    re.I,
)
_ROLE_ORDER = {"user": 0, "assistant": 1, "system": 2}
_ROLES: tuple[Literal["system", "user", "assistant"], ...] = (
    "system",
    "user",
    "assistant",
)


def matches(rule: Activation, history: list[str], extra: str = "") -> bool:
    if rule.constant:
        return True
    if not rule.keys or not rule.scan:
        return False
    text = "\n".join(history[-rule.scan :]) + extra
    original = text
    if not rule.case_sensitive:
        text = text.casefold()

    def hit(key: str) -> bool:
        if not key:
            return False
        if key.startswith("/") and re.fullmatch(r"/.+/[gimsu]*", key):
            return match_keyword(key, original)
        if not rule.case_sensitive:
            key = key.casefold()
        if rule.whole_words:
            return re.search(r"(?<!\w)" + re.escape(key) + r"(?!\w)", text) is not None
        return key in text

    if not any(hit(k) for k in rule.keys):
        return False
    if not rule.secondary:
        return True
    results = [hit(k) for k in rule.secondary]
    return (any(results), not all(results), not any(results), all(results))[rule.logic]


_RANDOM = re.compile(r"{{\s*random::([^{}]+)}}", re.I)


def _eligible(rule: Activation, history: list[str], extra: str) -> bool:
    if len(history) < rule.delay:
        return False
    if not (rule.cooldown or rule.sticky) or rule.constant:
        return matches(rule, history, extra)
    # Reconstruct timers from this chat only. Rollback removes later triggers.
    end = -1
    for i in range(max(1, rule.delay), len(history)):
        if i <= end + rule.cooldown and end >= 0:
            continue
        if matches(rule, history[max(0, i - rule.scan) : i]):
            end = i + max(1, rule.sticky) - 1
    if end >= len(history):
        return True
    if end >= 0 and end + rule.cooldown >= len(history):
        return False
    return matches(rule, history, extra)


def activated_entries(
    entries: list[tuple[Activation, str]], history: list[str], rng: random.Random
) -> list[tuple[Activation, str]]:
    """Expand once before scanning for other entries. Never resample an active entry."""

    def choose(match: re.Match[str]) -> str:
        options = match[1].split("::")
        return rng.choice(options).strip()

    pending = list(entries)
    chosen = []
    extra = ""
    used = set()
    for _ in range(8):
        remaining = []
        groups = defaultdict(list)
        selected = []
        for rule, text in pending:
            if rule.group and rule.group in used:
                continue
            if not _eligible(rule, history, extra):
                if not rule.exclude_recursion:
                    remaining.append((rule, text))
                continue
            if rule.probability < 100 and rng.randrange(100) >= rule.probability:
                continue
            if rule.group:
                groups[rule.group].append((rule, text))
            else:
                selected.append((rule, text))
        for name, candidates in groups.items():
            overrides = [pair for pair in candidates if pair[0].group_override]
            weights = [r.group_weight for r, _ in candidates]
            if overrides:
                selected.append(max(overrides, key=lambda pair: pair[0].order))
            elif any(weights):
                selected.append(rng.choices(candidates, weights=weights)[0])
            used.add(name)
        added = []
        for rule, text in selected:
            rendered = _RANDOM.sub(choose, text)
            chosen.append((rule, rendered))
            if not rule.prevent_recursion:
                added.append(rendered)
        if not remaining or not added:
            break
        extra += "\n" + "\n".join(added)
        pending = remaining
    return sorted(chosen, key=lambda pair: pair[0].order)


_ERA = {
    "ancient": re.compile(
        "宗门|灵气|修士|金丹|筑基|元婴|少侠|本宫|奴婢|茶盏|掌柜|银两|府邸|世子|殿下|皇上|娘娘|陛下|师兄|师姐|长老|剑气|江湖|客栈|镖局|衙门|丫鬟|小厮|折光楼|青石几|书院|绸缎|玉佩"
    ),
    "modern": re.compile(
        "手机|微信|外卖|电梯|地铁|写字楼|加班|奶茶|咖啡|公寓|超市|电脑|耳机|键盘|朋友圈|出租车|网约车|短视频|工资|打卡|健身房|空调|便利店|充电宝"
    ),
    "fantasy": re.compile(
        "魔力|魔法师|魔导师|公爵|伯爵|骑士团|冒险者|公会|精灵|矮人|龙族|圣女|教廷|王国|魔兽|法杖|咏唱|魔导|地下城|吟游诗人"
    ),
}


def _dialogue_slots(
    preset: Preset, conversation: list[ContextMessage]
) -> dict[str, str]:
    """Replay seeded picks so branching and undo also restore the pool cooldowns."""
    entries = [
        e for b in preset.books if b.enabled for e in b.entries if e.enabled and e.lines
    ]
    if not entries:
        return {}
    recent = defaultdict(list)
    slots: dict[str, list[str]] = {"core": [], "tail": []}
    for turn in range(max(0, len(conversation) - 128), len(conversation)):
        if conversation[turn].role != "user":
            continue
        text = "\n".join(
            m.content[-16000:] for m in conversation[max(0, turn - 1) : turn + 1]
        ).casefold()
        scores = sorted(
            ((len(p.findall(text)), k) for k, p in _ERA.items()), reverse=True
        )
        era = scores[0][1] if scores[0][0] > scores[1][0] else "any"
        candidates = []
        for i, entry in enumerate(entries):
            if entry.era not in ("any", era):
                continue
            score = sum(1 for key in entry.keys if key and key.casefold() in text)
            if score:
                candidates.append((-score, -entry.order, i))
        slots = {"core": [], "tail": []}
        budget = 1800
        count = 0
        rng = random.Random(f"{turn}:{text}")
        for _, _, i in sorted(candidates):
            entry = entries[i]
            blocked = {line for batch in recent[i] for line in batch}
            lines = list(dict.fromkeys(entry.lines))
            rng.shuffle(lines)
            lines.sort(key=lambda line: line in blocked)
            lines = lines[: entry.count]
            block = f"{entry.name}（参考语气与节奏，避免照抄原句）\n" + "\n".join(
                "- " + s for s in lines
            )
            if len(block) > budget:
                continue
            slots[entry.slot].append(block)
            budget -= len(block)
            if entry.cooldown:
                recent[i] = (recent[i] + [lines])[-entry.cooldown :]
            count += 1
            if count == 4:
                break
    return {"preset_lorebook::" + k: "\n\n".join(values) for k, values in slots.items()}


def apply_preset(
    parts: list[ContextMessage],
    preset: Preset | None,
    world_entries: list[tuple[Activation, str]] | None = None,
    *,
    seed: int | None = None,
    raw_history: list[dict] | None = None,
    phase: str = "",
    trace: list[str] | None = None,
) -> list[ContextMessage]:
    if preset is None and not world_entries:
        return parts

    state = {}
    if preset and any(p.enabled and p.template for p in preset.prompts):
        updates = (
            (
                m.get("eclipse_state", m.get("content"))
                for m in raw_history
                if m.get("role") == "assistant"
                and not m.get("tool_calls")
                and m.get("display_channel") != "hidden"
                and m.get("message_type") in (None, "", "message")
            )
            if raw_history is not None
            else (
                m.content
                for m in parts
                if m.role == "assistant"
                and not m.tool_calls
                and (m.metadata or {}).get("part") == "history"
            )
        )
        state = eclipse_state.for_templates(eclipse.replay(updates))

    # Count an assistant call and all consecutive tool results as a single unit.
    offsets = [
        i
        for i, part in enumerate(parts)
        if (part.metadata or {}).get("part") in ("history", "runtime")
        and part.role != "tool"
    ]
    start = offsets[0] if offsets else len(parts)
    conversation = [
        parts[i]
        for i in offsets
        if parts[i].role in ("user", "assistant") and not parts[i].tool_calls
    ]
    history = [m.content for m in conversation]
    last_user = next(
        (parts[i].content for i in reversed(offsets) if parts[i].role == "user"), ""
    )
    rng = random.Random(seed)
    variables: dict[str, str] = {}
    names = {
        "char": preset.char if preset else "写作助手",
        "user": preset.user if preset else "作者",
        "newline": "\n",
        "noop": "",
        "lastusermessage": last_user,
        "lastgenerationtype": "continue" if phase == "continue" else "normal",
    }
    if preset:
        names.update(_dialogue_slots(preset, conversation))
    remaining = 2_000_000

    def expand(match: re.Match[str]) -> str:
        nonlocal remaining
        token = match[1].strip()
        command, _, args = token.partition("::")
        command = command.lower()
        if command.startswith("//"):
            return ""
        if command == "setvar":
            key, _, value = args.partition("::")
            variables[key.strip()] = value
            return ""
        if command.startswith("roll "):
            dice, faces = map(int, command.split()[1].split("d"))
            if not faces or not dice:
                return ""
            return str(sum(rng.randint(1, faces) for _ in range(dice)))
        result = (
            variables.get(args.strip(), "")
            if command == "getvar"
            else names.get(token.lower(), "")
        )
        remaining -= len(result)
        if remaining < 0:
            raise ValueError("预设宏展开内容过长")
        return result

    before: list[ContextMessage] = []
    after: list[ContextMessage] = []
    if preset and preset.opening.strip():
        before.append(
            ContextMessage(
                "system",
                preset.opening,
                metadata={"part": "tavern_preset", "identifier": "opening"},
            )
        )
    relative = before
    injections: dict[int, list[tuple[int, int, ContextMessage]]] = defaultdict(list)

    def inject(message: ContextMessage, depth: int, order: int) -> None:
        depth = min(depth, len(offsets))
        index = offsets[-depth] if depth else len(parts)
        injections[index].append((_ROLE_ORDER[message.role], order, message))

    prompts = preset.prompts if preset else []
    disabled_slots = {p.identifier.lower() for p in prompts if not p.enabled}
    slots: dict[str, list[str]] = {"worldinfobefore": [], "worldinfoafter": []}
    for rule, text in activated_entries(world_entries or [], history, rng):
        text = re.sub(r"{{(user|char)}}", expand, text, flags=re.I)
        slot = "worldinfobefore" if rule.position == 0 else "worldinfoafter"
        if rule.position not in (4, 7) and slot in disabled_slots:
            continue
        if trace is not None:
            trace.append(text)
        if rule.position == 7:
            if rule.outlet:
                key = "outlet::" + rule.outlet.lower()
                names[key] = (names.get(key, "") + "\n" + text).strip()
        elif (
            preset and preset.prefix_cache and not rule.constant and rule.position != 4
        ):
            after.append(
                ContextMessage("system", text, metadata={"part": "world_book"})
            )
        elif rule.position == 4:
            inject(
                ContextMessage(
                    _ROLES[rule.role], text, metadata={"part": "world_book"}
                ),
                rule.depth,
                rule.order,
            )
        else:
            slots[slot].append(text)

    identifiers = {p.identifier.lower() for p in prompts}
    for key, blocks in slots.items():
        names[key] = "\n\n".join(blocks)
        if blocks and key not in identifiers:
            before.append(
                ContextMessage("system", names[key], metadata={"part": "world_book"})
            )

    for prompt in prompts:
        if prompt.identifier == "chatHistory":
            relative = after
            continue
        extra = phase == "status"
        if prompt.identifier == "ry-uni-mvu-extra-order":
            if not extra or not prompt.template:
                continue
        elif not prompt.enabled:
            continue
        if (
            preset
            and preset.separate_status
            and phase in ("main", "continue")
            and prompt.template
            and prompt.identifier in ("ry-uni-mvu-rules", "ry-uni-mvu-format")
        ):
            continue
        source = prompt.content
        if prompt.template:
            source = eclipse.render(
                prompt.identifier,
                source,
                state,
                variables,
                names["user"],
                last_user,
                extra=extra,
            )
        elif "<%" in source:
            continue
        content = _MACRO.sub(expand, source).strip()
        content = (
            re.sub(r"<%.*?%>", "", content, flags=re.S).strip()
            if "<%" in content
            else content
        )
        if not content:
            continue
        message = ContextMessage(
            role=prompt.role,
            content=content,
            metadata={"part": "tavern_preset", "identifier": prompt.identifier},
        )
        if prompt.depth is None:
            relative.append(message)
        else:
            inject(message, prompt.depth, prompt.order)

    result = [*parts[:start], *before]
    for index in range(start, len(parts) + 1):
        if index in injections:
            result.extend(
                m for _, _, m in sorted(injections[index], key=lambda item: item[:2])
            )
        if index < len(parts):
            result.append(parts[index])
    result.extend(after)
    if not preset:
        return result
    result = filter_history(result, preset.rules, preset.history_window, preset.recall)
    if preset.replacements:
        pattern = re.compile(
            "|".join(
                re.escape(k) for k in sorted(preset.replacements, key=len, reverse=True)
            )
        )

        def redact(m):
            if (
                m.role == "tool"
                or m.tool_calls
                or (m.metadata or {}).get("part")
                not in ("world_book", "history", "tavern_preset", "runtime")
            ):
                return m
            return replace(
                m,
                content=pattern.sub(
                    lambda hit: preset.replacements[hit[0]], m.content, count=1000
                ),
            )

        result = [redact(m) for m in result]
    return result
