# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Optional Eclipse output transport and bounded follow-up requests."""

import re

TRANSPORT_TAG = "openfic_riyue_transport"
TRANSPORT = {
    "name": "riyue_content",
    "description": "Deliver the complete tagged story response as content without running an action.",
    "parameters": {
        "type": "object",
        "properties": {"content": {"type": "string"}},
        "required": ["content"],
    },
}
FOLLOWUP = {
    "continue": "请紧接上条未完成的回复续写，从中断处开始，保留原有格式并补全未闭合标签。不要重复已有文字，不要调用工具。",
    "status": "对刚才的正文单独结算状态，只输出一个完整的 <RyUniUpdate> 块（含 JSONPatch 数组），末尾加 <RyUniStatusPlaceHolder/>。不要续写或调用工具。",
}


def delivery(calls):
    if not calls or len(calls) != 1 or calls[0].get("name") != "riyue_content":
        return None
    args = calls[0].get("args")
    value = args.get("content") if isinstance(args, dict) else None
    return value if isinstance(value, str) and value.strip() else None


def followup(preset, text, phase, count, truncated=False):
    if not preset or phase == "status" or not text.strip():
        return ""
    text = text.lower()
    unfinished = (
        truncated
        or any(
            text.rfind("<" + tag + ">") > text.rfind("</" + tag + ">")
            for tag in (
                "content",
                "thinking",
                "think",
                "ryuniupdate",
                "jsonpatch",
                "ry_chat",
                "options",
                "updatevariable",
            )
        )
        or bool(re.search(r"</(?:think|thinking)>\s*$", text))
    )
    if unfinished and count < preset.continue_limit:
        return "continue"
    if (
        preset.separate_status
        and not unfinished
        and "<ryuniupdate" not in text
        and any(
            p.enabled and p.template and p.identifier == "ry-uni-mvu-format"
            for p in preset.prompts
        )
    ):
        return "status"
    return ""
