# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Apply Eclipse's reading mode to a freshly loaded copy, never to the library."""

import re

from app.storage.services.tavern_presets import Preset

_STORY = {
    "d8671031-c4bd-454d-839a-bea5026bf0ca",  # POV_FIRST
    "7c43b557-7315-44aa-9189-64b9b0d6098f",  # POV_SECOND
    "83edc4ac-aa88-43e7-bdd3-c40d1762961f",  # POV_THIRD
    "ad4c1efe-c613-4189-9bdd-eca528e2196f",  # POV_GOD
    "464072dd-970b-477a-8829-decbb9cc1dda",  # NARR_SUBJECTIVE
    "37c9705f-b4dd-4cde-acf1-e59ddfd28708",  # NARR_OBJECTIVE
    "ry-zhuanshu-universal",  # ZHUANSHU_UNIVERSAL
    "86a2e5f4-3b56-47c1-9c77-61157f82a300",  # ZHUANSHU_DAILY
    "2d52ee45-9412-4a80-bc36-4b69186fd772",  # ZHUANSHU_XIUXIAN
    "ry-zhuanshu-custom",  # ZHUANSHU_CUSTOM
    "bf596b32-597d-437a-9113-f1bbbc3442fc",  # GW_FULL
    "9b813425-a2f0-4a32-8b83-12b5c397aeac",  # GW_GRAB
    "01d4477e-3131-436d-afc8-a1b5563a775e",  # GW_CO_PILOT
    "ry-gw-speak-only",  # GW_SPEAK_ONLY
    "e70cb105-fefe-4297-96a2-04965249fe23",  # GW_ANTI_GRAB_RELAY
    "ry-gw-custom",  # GW_CUSTOM
    "e7436c11-8691-49c0-987d-39d8109f92c0",  # TUCAO_DUAL
    "ry-tucao-light",  # TUCAO_LIGHT
    "6f283554-e07c-433d-bbf2-45fc9bb8d9a9",  # FMT_STORY
    "f44cc9c5-8efb-43a6-b801-1d32ee7135c8",  # FMT_IMAGE
    "b64fc584-0518-4b99-8990-643625276ae4",  # TIANJI_MASTER
    "ry-tianji-summary",  # TIANJI_SUMMARY
    "ffbf2838-e724-482d-9125-8c3bb19959f4",  # INNER_USER
    "61d63ef9-c152-4fad-91d6-366d0727a025",  # INNER_CHAR
    "e8d8ed8b-99f5-465e-91ba-895ff28322b5",  # ACTION_OPTIONS
    "ry-options-ten-dir",  # OPTIONS_TEN_DIR
    "ry-options-custom",  # OPTIONS_CUSTOM
    "367e5d25-3ff8-484d-bfd7-a4b631fd36ac",  # SE_DIRECTOR
    "d8e4b241-be25-4009-9b37-f5a90a4c7427",  # LENGTH_RULE
    "ry-dice-pool",  # DICE_POOL
    "ry-persona-branch",  # PERSONA_BRANCH
    "ry-pace-length-anti-lazy",  # PACE_LENGTH_ANTI_LAZY
    "17288d3d-0c33-4b55-9d12-5661fbc9b421",  # XIAO_ZONGJIE
    "7a1f54a8-0391-45f2-ab6e-80730914a039",  # TAIL_NATIVE_REASONING
    "1dd3fbbf-1796-45d6-9cd9-6b6f2cad2208",  # TAIL_THINK_PREFILL
    "d192c080-d5a7-43f4-bd56-ddc30ec6b282",  # TAIL_NOTHINK_PREFILL
    "97fcdcd6-bc97-41ad-8ecd-f33266953bcd",  # TAIL_CREATIVE_PREFILL
    "e8042edc-29f5-4921-8f59-a931e72430ab",  # TAIL_CHAT_PREFILL
    "jailbreak",  # THINK_0
    "1bdcc7dc-e3ee-447e-a317-dbee677c5a33",  # THINK_1
    "bbda9ee5-8efa-452c-96d3-52edb5a4bea6",  # THINK_2
    "cf4cc993-ae6f-4bdd-a4b9-438477fda744",  # THINK_3
    "18d066fa-3dac-417a-a7c3-478972ee0d9c",  # THINK_4
    "765adc6c-e730-4cde-94e9-0d39c0caabf9",  # THINK_5
    "2d736b2b-1eca-4b69-8e68-8a953224009f",  # THINK_6
    "7921e1c4-756c-4b92-8ad3-4639b204cac9",  # THINK_7
    "266be898-2f14-4731-af30-12e58d223a88",  # THINK_8
    "dd3deba2-209c-4f09-b36d-1660576a70dd",  # THINK_9
    "67a0a3ad-c2ef-479c-8f53-5c789ef6752a",  # THINK_10
    "ry-cot-yunshui-ejs",  # THINK_11
    "ry-cot-custom",  # THINK_12
}
_READING = {
    "ry-chat-bridge",
    "1821c720-6f50-4398-b5e4-943034bd760e",  # GW_ANTI_GRAB
    "c2639d1e-011e-4868-bda0-c176fa50e9d4",  # FMT_CHAT
    "f11f2246-7c67-4913-9ab6-21c96b6a86f0",  # TAIL_NOTHINK_CHAT
}
_SPEAKERS = {
    "500bca3f-ca73-41e1-9d5e-dc764b00c18d": ("ming", "明"),
    "912f0e6e-6a54-47f8-9dbf-7375481a2fc7": ("ri", "日"),
    "8d3d1d77-6903-4259-826a-36c91216dd12": ("yue", "月"),
    "ry-appearance-custom": ("custom", "自定义"),
}


def apply_reading(preset: Preset):
    cfg = preset.reading
    if not cfg or not any(p.identifier == "ry-chat-bridge" for p in preset.prompts):
        return
    active = [(key, name) for key, name in _SPEAKERS.values() if key in cfg.speakers]
    names = "、".join(name for _, name in active)
    bubbles = "\n".join(
        f"<chat_{key}>（{name}的口语回复）</chat_{key}>" for key, name in active
    )
    for p in preset.prompts:
        if p.identifier in _SPEAKERS:
            p.enabled = _SPEAKERS[p.identifier][0] in cfg.speakers
        elif (
            p.identifier in _STORY
            or p.identifier.startswith("ry-uni-mvu-")
            or p.identifier == "ry-mvu-sync"
        ):
            p.enabled = False
        elif p.identifier in _READING:
            p.enabled = True
        if p.identifier == "ry-chat-bridge" and not p.template:
            text = re.sub(
                r"{{setvar::chat_active_speakers::[^{}]*}}",
                lambda _: "{{setvar::chat_active_speakers::仅允许" + names + "发言。}}",
                p.content,
            )
            text = re.sub(
                r"<ry_chat>.*?</ry_chat>",
                lambda _: "<ry_chat>\n" + bubbles + "\n</ry_chat>",
                text,
                count=1,
                flags=re.S,
            )
            text = re.sub(
                r"(?m)^- \*\*出场化身\*\*：.*$", "- **出场化身**：" + names + "。", text
            )
            if cfg.instruction.strip():
                text = (
                    text.partition("# 本轮伴读姿态")[0]
                    + "\n本轮伴读要求："
                    + cfg.instruction.strip()
                    + "\n仅允许"
                    + names
                    + "发言，使用对应气泡标签，不推进剧情。"
                )
            p.content = text
    for rule in preset.rules:
        if rule.target == "history" and "只保留用户输出一层" in rule.name:
            rule.enabled = False
    preset.history_window = None
    preset.separate_status = False
