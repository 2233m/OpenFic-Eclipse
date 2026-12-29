# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Apply text-only history rules to a copy of the model input."""

import re
from dataclasses import replace
from functools import lru_cache
from time import monotonic

import regex

from app.agent_runtime.context.types import ContextMessage
from app.storage.services.tavern_presets import RegexRule


@lru_cache(maxsize=128)
def _pattern(source: str):
    match = re.fullmatch(r"/(.*)/([gimsu]*)", source, re.S)
    pattern, flags = match.groups() if match else (source, "")
    # Do not compile very large bounded repeats. The search timeout only
    # applies after compilation.
    if re.search(r"\{(?:\d{5,}|\d*,\d{5,})", pattern):
        raise ValueError
    return regex.compile(
        pattern,
        sum(
            flag
            for k, flag in (("i", regex.I), ("m", regex.M), ("s", regex.S))
            if k in flags
        ),
    ), 0 if "g" in flags else 1


def match_keyword(source: str, text: str) -> bool:
    if len(source) > 256:
        return False
    try:
        pattern, _ = _pattern(source)
        return pattern.search(text[-200000:], timeout=0.005) is not None
    except (regex.error, TimeoutError, ValueError, OverflowError, RecursionError):
        return False


def _substitute(rule: RegexRule, text: str, timeout: float) -> str:
    pattern, count = _pattern(rule.pattern)
    remaining = 500_000

    def substitute(match):
        nonlocal remaining

        def capture(token):
            nonlocal remaining
            if token[1] == "$":
                return "$"
            index = 0 if token[1] == "&" else int(token[1])
            value = (match[index] or "") if index <= pattern.groups else token[0]
            remaining -= len(value)
            if remaining < 0:
                raise ValueError
            return value

        replacement = re.sub(r"\$(\$|&|\d{1,2})", capture, rule.replacement)
        remaining -= len(rule.replacement) + 1
        if remaining < 0:
            raise ValueError
        return replacement

    return pattern.sub(substitute, text, count=count, timeout=timeout)


def _recall(parts, window, limit):
    if not limit or window is None:
        return set()
    history = [
        m
        for m in parts
        if (m.metadata or {}).get("part") == "history"
        and not (m.metadata or {}).get("compaction_id")
        and m.role in ("user", "assistant")
        and not m.tool_calls
    ]

    def terms(text):
        return set(
            re.findall(r"[a-z0-9]{2,}", text.lower())
            + re.findall(r"(?=([一-鿿]{2}))", text)
        )

    query = terms(
        next((m.content[-4000:] for m in reversed(history) if m.role == "user"), "")
    )
    scores = []
    for index, m in enumerate(history[: max(0, len(history) - window)]):
        if m.role != "assistant":
            continue
        summary = re.search(
            r"<(outline_record|ta_record|tw_record)\b[^>]*>(.*?)</\1\s*>",
            m.content,
            re.I | re.S,
        )
        if summary:
            scores.append((len(query & terms(summary[2][:8000])), index))
    ranked = sorted(scores[:-2], reverse=True)
    return {id(history[i]) for _, i in scores[-2:] + ranked[:limit]}


def filter_history(
    parts: list[ContextMessage],
    rules: list[RegexRule],
    window: int | None = None,
    recall: int = 0,
) -> list[ContextMessage]:
    rules = [r for r in rules if r.enabled and r.target == "history"]
    if not rules and window is None:
        return parts
    keep = _recall(parts, window, recall)
    result = []
    depth = 0
    deadline = monotonic() + 0.15
    seen_user = False
    for part in reversed(parts):
        if (
            (part.metadata or {}).get("part") != "history"
            or (part.metadata or {}).get("compaction_id")
            or part.role not in ("user", "assistant")
            or part.tool_calls
        ):
            result.append(part)
            continue
        text = part.content
        is_user = part.role == "user"
        if (
            not is_user
            and window is not None
            and depth >= window
            and len(text) < 500000
        ):
            summary = re.search(
                r"<(outline_record|ta_record|tw_record)\b[^>]*>(.*?)</\1\s*>",
                text,
                re.I | re.S,
            )
            if summary:
                if recall and id(part) not in keep:
                    depth += 1
                    continue
                body = re.sub(
                    r"<user_record\b[^>]*>.*?</user_record\s*>",
                    "",
                    summary[2],
                    flags=re.S | re.I,
                ).strip()
                if body:
                    text = f"<outline_record>【历史摘要】\n{body}\n</outline_record>"
        current = is_user and not seen_user
        seen_user |= is_user
        for rule in rules:
            if (
                (1 if is_user else 2) not in rule.placement
                or depth < (rule.min_depth or 0)
                or (rule.max_depth is not None and depth > rule.max_depth)
            ):
                continue
            left = deadline - monotonic()
            if left <= 0 or len(text) > 500_000:
                break
            try:
                text = _substitute(rule, text, min(0.015, left))
            except (
                regex.error,
                ValueError,
                TimeoutError,
                RecursionError,
                OverflowError,
            ):
                continue
        if text.strip() or part.attachments:
            result.append(replace(part, content=text))
        elif current:
            result.append(part)
        depth += 1
    return result[::-1]
