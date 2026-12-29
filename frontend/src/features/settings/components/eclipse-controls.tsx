// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import { Button, Flex, Switch, Text } from "@radix-ui/themes";
import { useTranslation } from "react-i18next";

import { SimpleSelect } from "@/components/select";

import type { PresetInput, TavernPrompt } from "../lib/tavern-preset";

type Config = PresetInput["preset"];
const groups = [
  ["style", /文风 · /],
  ["pov", /^🎦 (?:[第共])/],
  ["voice", /叙事 · (?:主观|客观)/],
  ["ghost", /代写 · /],
  ["relay", /转述 · /],
  ["actions", /选项 · (?:行动|十向|✍)/],
  ["personality", /人格 · /],
  ["thought", /^🧠(?:EJS)? 思维 · (?!伴读|角色聊天)/],
] as const;
const pretty = (p: TavernPrompt) => p.name.replace(/^.*? · /, "").replace(/（选一）$/, "");

export function EclipseControls({
  preset,
  change,
  disabled,
}: {
  preset: Config;
  change: (patch: Partial<Config>) => void;
  disabled: boolean;
}) {
  const { t } = useTranslation();
  const { prompts, rules = [] } = preset;
  const available = prompts.filter(
    (p) => !p.name.includes("区间开始") && !p.name.includes("区间结束"),
  );
  const mood = available.filter((p) => p.name.includes("世界主调 · "));
  const status = prompts.filter(
    (p) => p.template && /^ry-uni-mvu-(initvar|template|rules|format)$/.test(p.identifier),
  );
  const display = rules.filter(
    (r) =>
      r.target === "display" &&
      /^(正文美化|时间美化|用户输入美化|美化选项|小总结美化$|日月通用MVU状态栏_显示)/.test(r.name),
  );
  function setGroup(items: TavernPrompt[], active: string[]) {
    change({
      prompts: prompts.map((p) =>
        items.includes(p) ? { ...p, enabled: active.includes(p.identifier) } : p,
      ),
    });
  }
  return (
    <details>
      <summary style={{ cursor: "pointer", fontSize: 14, fontWeight: 500 }}>
        {t("tavern.quick")}
      </summary>
      <Flex
        direction="column"
        gap="3"
        mt="3"
      >
        <div className="tavern-fields">
          {groups.map(([key, test]) => {
            const items = available.filter((p) => test.test(p.name));
            if (items.length < 2) return null;
            const active = items.filter((p) => p.enabled);
            const options = [
              { value: "off", label: t("tavern.pace_off") },
              ...items.map((p) => ({ value: p.identifier, label: pretty(p) })),
            ];
            if (active.length > 1) options.unshift({ value: "mixed", label: t("tavern.mixed") });
            return (
              <Text
                key={key}
                size="2"
                as="label"
              >
                {t("tavern.group_" + key)}
                <SimpleSelect
                  triggerStyle={{ width: "100%" }}
                  triggerAriaLabel={t("tavern.group_" + key)}
                  disabled={disabled}
                  value={active.length > 1 ? "mixed" : (active[0]?.identifier ?? "off")}
                  options={options}
                  onChange={(v) => {
                    if (v !== "mixed") setGroup(items, [v]);
                  }}
                />
              </Text>
            );
          })}
        </div>
        {mood.length > 0 && (
          <Flex
            wrap="wrap"
            align="center"
            gap="2"
          >
            <Text size="2">{t("tavern.tone")}</Text>
            {mood.map((p) => (
              <Button
                size="1"
                variant={p.enabled ? "solid" : "surface"}
                disabled={disabled}
                key={p.identifier}
                aria-pressed={p.enabled}
                onClick={() => setGroup([p], p.enabled ? [] : [p.identifier])}
              >
                {pretty(p).split("（")[0]}
              </Button>
            ))}
          </Flex>
        )}
        {status.length === 4 && (
          <Text
            as="label"
            size="2"
          >
            <Switch
              size="1"
              checked={status.every((p) => p.enabled)}
              disabled={disabled}
              onCheckedChange={(checked) =>
                change({
                  prompts: prompts.map((p) =>
                    status.includes(p) ? { ...p, enabled: checked } : p,
                  ),
                  separate_status: checked ? preset.separate_status : false,
                })
              }
            />{" "}
            {t("tavern.manageState")}
          </Text>
        )}
        <Flex
          wrap="wrap"
          gap="2"
        >
          {display.map((r) => (
            <Button
              key={r.name}
              variant={r.enabled ? "soft" : "outline"}
              color={r.enabled ? "indigo" : "gray"}
              size="1"
              aria-pressed={r.enabled}
              disabled={disabled}
              onClick={() =>
                change({
                  rules: rules.map((rule) =>
                    rule === r ? { ...rule, enabled: !rule.enabled } : rule,
                  ),
                })
              }
            >
              {r.name.split(/[（_]/)[0]}
            </Button>
          ))}
        </Flex>
      </Flex>
    </details>
  );
}
