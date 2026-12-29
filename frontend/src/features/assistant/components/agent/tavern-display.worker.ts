// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import type { TavernRegex } from "@/features/settings/lib/tavern-preset";

import { splitChoices } from "./tavern-choices";

// Only pattern and replacement data enter this worker. No dynamic JS or HTML execution.
self.onmessage = ({ data }: { data: { text: string; rules: TavernRegex[] } }) => {
  let output = data.text;
  const choices: string[] = [];
  for (const rule of data.rules) {
    const parsed = rule.pattern.match(/^\/(.*)\/([gimsu]*)$/s);
    try {
      const pattern = parsed ? new RegExp(parsed[1], parsed[2]) : new RegExp(rule.pattern);
      let budget = 500_000;
      const interactive =
        rule.pattern.includes("<options") &&
        rule.replacement === "<details open><summary>选项</summary>$1</details>";
      output = output.replace(pattern, (...args: unknown[]) => {
        if (interactive && typeof args[1] === "string") {
          const items = splitChoices(args[1]);
          if (items.length && choices.length + items.length <= 40) {
            choices.push(...items);
            return "";
          }
        }
        const result = rule.replacement.replace(/\$(\$|&|\d{1,2})/g, (token, key: string) => {
          if (key === "$") return "$";
          const i = key === "&" ? 0 : Number(key);
          const value = i < args.length - 2 ? String(args[i] ?? "") : token;
          budget -= value.length;
          if (budget < 0) throw Error("Too much output");
          return value;
        });
        budget -= rule.replacement.length + 1;
        if (budget < 0) throw Error("Too much output");
        return result;
      });
      if (output.length > 500_000) {
        output = data.text;
        break;
      }
    } catch {
      /* Skip invalid rules and excessive substitutions. */
    }
  }
  self.postMessage({ output: output.trim(), choices });
};
