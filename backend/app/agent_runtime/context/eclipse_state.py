# Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
"""Eclipse v5 state fields. Keep sparse snapshots and user extensions intact."""

import calendar
import math
import re
from datetime import datetime, timedelta


def _strings(names):
    return dict.fromkeys(names.split(), str)


_ADVANCE = {"年": (0, 100), "月": (0, 120), "天": (0, 3650), "小时": (0, 8760)}
_PROFILE = _strings("性别 年龄 身份与阶位 身高 体重 三围 日常穿着 立档时间")
_CURRENT = {
    **_strings(
        "当前动作 当前身体状态 当前态度 内心想法 穿戴道具 特殊状态 事后状态 最近互动"
    ),
    "当前穿着": _strings("上装 下装 内衣 内裤 饰品 其它"),
    "私密反应": _strings("敏感状态 湿润状态 分泌状态 外观状态 当前感受"),
    "亲密步骤": (0, 4),
}
_RECORD = {
    **_strings(
        "上次月经日期 经期影响 受孕日期 孕期与生育备注 最近受孕判定 胎数与发育 泌乳与胸围 近期内射追溯 孕期身心感受"
    ),
    "周期天数": (20, 45),
    "经期天数": (2, 10),
    "怀孕状态": ("未怀孕", "已怀孕", "产褥哺乳期"),
    "受孕模式": ("", "关闭", "概率", "必孕"),
}
_PRIVATE = _strings("性爱经验 持久痕迹 性癖好 胸部特征 臀腿特征 阴部特征 敏感点")
_PROGRESS = {"是否正在性爱": bool, "高潮进度": (0, 100), "本次高潮次数": (0, 999)}
_PERSON = {
    **_strings("与主角关系 好感度描述 欲望描述"),
    "档位": ("速记档", "完整档"),
    "是否在场": bool,
    "是否已与主角建立关系": bool,
    "是伴侣": bool,
    "亲密关系": bool,
    "常驻生理": bool,
    "好感度": (-100, 100),
    "欲望": (0, 100),
    "基础档案": {**_PROFILE, **_strings("外貌与体型 性格与喜好")},
    "当前状态": {
        **_CURRENT,
        **_strings("当前位置 当前心情"),
        "性爱状态": {**_PROGRESS, "当前体位与动作": str},
    },
    "心智与观念": {**_strings("核心观念 潜意识倾向"), "重大经历烙印": [str]},
    "生理记录": _RECORD,
    "私密档案": {
        **_PRIVATE,
        **_strings("亲密熟稔度 身体改造与烙印"),
        "是否为处女": bool,
        "部位开发": _strings("口腔 胸部 阴蒂 阴道 后庭"),
        "高潮阈值": (1, 100),
        "累计高潮": (0, 99999),
        "性爱日志": [_strings("时间 地点 姿势 内容 结果")],
    },
}
_SCHEMA = {
    "世界": {
        **_strings(
            "当前时间 当前地点 天气 气温 环境描述 天气与环境 当前事件 上次场景切换"
        ),
        "时间推进": _ADVANCE,
        "季节": ("", "春", "夏", "秋", "冬"),
        "待赴约定": [str],
    },
    "主角": {
        "基础档案": {
            **_PROFILE,
            **_strings("姓名 外貌与体态 核心特质 体质与性器强化 喜好"),
            "性别": ("男", "女", "未知"),
        },
        "当前状态": {**_CURRENT, **_strings("当前情绪 携带与核心资源")},
        "物品栏": {None: {"数量": (0, 999999), "类型": str, "描述": str}},
        "是否正在亲密": bool,
        "亲密对象": str,
        "是否为处女": bool,
        "生理记录": _RECORD,
        "私密资料": _PRIVATE,
        "性爱状态": {
            **_PROGRESS,
            "射精紧迫度": (0, 100),
            "本次射精次数": (0, 999),
            "24h射精累计": (0, 999),
            "不应期剩余": (0, 1440),
            "复勃起能力": (0, 100),
            "性疲乏度": (0, 100),
            "高潮阈值": (1, 100),
            "累计高潮总数": (0, 99999),
        },
        "性爱日志": {None: [str]},
    },
    "角色": {None: _PERSON},
}


def _normalize(value, field):
    if isinstance(field, dict):
        if not isinstance(value, dict):
            raise ValueError
        for key, item in value.items():
            child = field.get(key, field.get(None))
            if child is not None:
                value[key] = _normalize(item, child)
    elif isinstance(field, list):
        if not isinstance(value, list):
            raise ValueError
        return [_normalize(item, field[0]) for item in value]
    elif isinstance(value, (dict, list)) or value is None:
        raise ValueError
    elif field is bool:
        return str(value).strip().lower() in {
            "1",
            "true",
            "是",
            "有",
            "开启",
            "开",
            "在场",
            "yes",
            "on",
        }
    elif field is str:
        return str(value)
    elif isinstance(field[0], str):
        text = str(value).strip()
        if text in field:
            return text
        return next(
            (item for item in field if item and text.startswith(item)), field[0]
        )
    else:
        number = float(value)
        if not math.isfinite(number):
            raise ValueError
        return min(
            field[1], max(field[0], int(number) if number.is_integer() else number)
        )
    return value


_MODERN = re.compile(
    r"^(\d{4})[-/年](\d{1,2})[-/月](\d{1,2})日?(?:[T\s·]*(\d{1,2}):(\d{1,2}))?"
)
_ANCIENT = re.compile(
    r"^(.*?)(\d+|[零〇一二三四五六七八九十百千]{1,12})[年载][·.\s-]*"
    r"(\d+|[正一二三四五六七八九十冬腊]{1,3})月[·.\s-]*"
    r"(\d+|[初十廿一二三四五六七八九]{1,3})日?[·.\s-]*([子丑寅卯辰巳午未申酉戌亥])?时?"
)
_HOURS = "子丑寅卯辰巳午未申酉戌亥"
_DIGITS = "零一二三四五六七八九"
_MONTHS = "正二三四五六七八九十冬腊"
_DAYS = (
    "初一 初二 初三 初四 初五 初六 初七 初八 初九 初十 十一 十二 十三 十四 十五 十六 十七 十八 十九 二十 廿一 廿二 廿三 廿四 廿五 廿六 廿七 廿八 廿九 三十"
).split()


def _number(s):
    if s.isdecimal():
        return int(s)
    if s in _DAYS:
        return _DAYS.index(s) + 1
    if s in _MONTHS and len(s) == 1:
        return _MONTHS.index(s) + 1
    s = s.replace("〇", "零")
    for unit, base in (("千", 1000), ("百", 100), ("十", 10)):
        head, sep, tail = s.partition(unit)
        if sep:
            return _number(head or "一") * base + (_number(tail) if tail else 0)
    return int("".join(str(_DIGITS.index(d)) for d in s))


def _year(n):
    if not 1 <= n <= 9999:
        return str(n)
    digits = str(n)
    result = ""
    for i, d in enumerate(digits):
        if d == "0":
            if not result.endswith("零"):
                result += "零"
        else:
            result += _DIGITS[int(d)] + ("", "十", "百", "千")[len(digits) - 1 - i]
    return re.sub("^一十", "十", result.rstrip("零"))


def _ancient(text, years, months, days, hours):
    steps = (hours + 1) // 2
    match = _ANCIENT.match(text)
    if not match:
        return re.sub(
            f"([{_HOURS}])时?",
            lambda m: _HOURS[(_HOURS.index(m[1]) + steps) % 12] + "时",
            text,
            count=1,
        )
    prefix, y, m, d, h = match.groups()
    carry, hour = divmod(_HOURS.index(h or "辰") + steps, 12)
    carry, day = divmod(_number(d) - 1 + days + carry, 30)
    carry, month = divmod(_number(m) - 1 + months + carry, 12)
    year = _number(y) + years + carry
    ys = str(year) if y.isdecimal() else (_year(year) if years + carry else y)
    ms = str(month + 1) if m.isdecimal() else _MONTHS[month]
    ds = str(day + 1) + "日" if d.isdecimal() else _DAYS[day]
    sep = "·" if "·" in text else ""
    return f"{prefix}{ys}年{sep}{ms}月{ds}{sep}{_HOURS[hour]}时"


def _season(month):
    return "冬春夏秋冬"[month // 3]


def normalize(data):
    """Validate supplied fields only. Consume a time delta exactly once."""
    _normalize(data, _SCHEMA)
    world = data.get("世界", {})
    text = world.get("当前时间", "").strip()
    advance = world.get("时间推进", {})
    years, months, days, hours = (int(advance.get(k, 0)) for k in _ADVANCE)
    if advance:
        world["时间推进"] = dict.fromkeys(_ADVANCE, 0)
    if not text or len(text) > 256:
        return
    modern = _MODERN.match(text)
    if modern:
        year, month, day = map(int, modern.groups()[:3])
        try:
            start = datetime(
                year,
                month,
                day,
                min(23, int(modern[4] or 8)),
                min(59, int(modern[5] or 0)),
            )
        except ValueError:
            return
        if years or months or days or hours:
            offset, target = divmod(month - 1 + months, 12)
            year += years + offset
            date = start.replace(
                year=year,
                month=target + 1,
                day=min(day, calendar.monthrange(year, target + 1)[1]),
            )
            date += timedelta(days=days, hours=hours)
            world["当前时间"] = date.isoformat(" ", timespec="minutes")
            if _season(date.month) != _season(month):
                world["季节"] = _season(date.month)
        if not world.get("季节"):
            world["季节"] = _season(month)
    elif years or months or days or hours:
        world["当前时间"] = _ancient(text, years, months, days, hours)


def for_templates(data):
    """Expose read-only character summaries without persisting derived fields."""
    roles = data.get("角色", {})
    if not roles:
        return data
    profiles, chain, present = [], [], []
    for name, role in roles.items():
        base = role.get("基础档案", {})
        current = role.get("当前状态", {})
        relation = role.get("与主角关系")
        here = role.get("是否在场", True)
        attitude = current.get("当前态度")
        score = f"好感{role.get('好感度', 0)}"
        parts = [base.get("性别") or "女", base.get("身份与阶位"), relation, score]
        profiles.append(name + "：" + "；".join(filter(None, parts)))
        if here:
            status = [current.get(key) for key in ("当前态度", "当前动作", "当前心情")]
            present.append(name + "：" + "；".join(filter(None, parts + status)))
        if (role.get("是否已与主角建立关系") or relation) and len(chain) < 24:
            line = "；".join(filter(None, [relation or "相识", score, attitude]))
            chain.append(("【在场】" if here else "") + name + "：" + line)
    return {
        **data,
        "_关系链": "\n".join(chain) or "暂无已建立关系",
        "_在场角色显示": "\n".join(present) or "当前无角色在场",
        "_已知人物档案": "\n".join(profiles),
    }
