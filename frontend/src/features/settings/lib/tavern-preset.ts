// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import { z } from "zod";

const identifier = z.string().trim().min(1).max(256);
const entry = z.object({
  identifier,
  enabled: z.boolean().optional(),
});
const group = z.object({
  character_id: z.union([z.string(), z.number()]).optional(),
  order: z.array(entry),
});
const source = z.object({
  name: z.string().optional(),
  prompts: z
    .array(
      entry.extend({
        name: z.string().nullish(),
        role: z.enum(["system", "user", "assistant"]).nullish(),
        content: z.string().nullish(),
        marker: z.boolean().optional(),
        injection_position: z.coerce.number().int().min(0).max(1).optional(),
        injection_depth: z.coerce.number().int().min(0).max(10000).nullish(),
        injection_order: z.coerce.number().int().min(0).max(10000).nullish(),
        injection_trigger: z.array(z.string()).nullish(),
      }),
    )
    .min(1)
    .max(2000),
  prompt_order: z.union([z.array(group), z.array(entry)]).optional(),
});

export const samplingLimits = {
  temperature: [0, 2],
  top_p: [0, 1],
  top_k: [0, 128],
  min_p: [0, 1],
  top_a: [0, 1],
  frequency_penalty: [-2, 2],
  presence_penalty: [-2, 2],
  repetition_penalty: [0, 2],
  max_tokens: [1, 2000000],
} as const;

type Parameter = keyof typeof samplingLimits;
export interface TavernPrompt {
  template?: boolean;
  identifier: string;
  name: string;
  role: "system" | "user" | "assistant";
  content: string;
  enabled: boolean;
  depth?: number;
  order: number;
}

export interface PresetInput {
  name: string;
  preset: {
    prompts: TavernPrompt[];
    reading?: { speakers: ("ming" | "ri" | "yue" | "custom")[]; instruction: string };
    books?: DialogueBook[];
    history_window?: number;
    prefix_cache?: boolean;
    continue_limit?: number;
    recall?: number;
    opening?: string;
    separate_status?: boolean;
    status_model?: string;
    replacements?: Record<string, string>;
    rules?: TavernRegex[];
    sampling: Partial<Record<Parameter, number>>;
    use_sampling: boolean;
    user: string;
    char: string;
  };
}

const history: TavernPrompt = {
  identifier: "chatHistory",
  name: "Chat History",
  role: "system",
  content: "",
  enabled: true,
  order: 100,
};

function getOrder(order: z.infer<typeof source>["prompt_order"]) {
  if (!order?.length) return undefined;
  if ("identifier" in order[0]) return order as z.infer<typeof entry>[];
  const groups = order as z.infer<typeof group>[];
  // Current global profile, then legacy global, then a character-specific export.
  return (
    groups.find((g) => String(g.character_id) === "100001") ??
    groups.find((g) => String(g.character_id) === "100000") ??
    groups[0]
  ).order;
}

/** Normalize locally. Provider URLs, headers, credentials and helper scripts never leave the browser. */
export function parseTavernPreset(
  text: string,
  filename: string,
  allowed = new Map<string, string>(),
) {
  const raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  const data = source.parse(raw);
  const order = getOrder(data.prompt_order);
  const byId = new Map(data.prompts.map((p) => [p.identifier, p]));
  if (byId.size !== data.prompts.length) throw new Error("Duplicate prompt identifier");
  const prompts: TavernPrompt[] = [];
  const seen = new Set<string>();
  let skipped = 0;
  let templates = 0;
  for (const item of order ?? data.prompts) {
    if (seen.has(item.identifier)) continue;
    seen.add(item.identifier);
    if (item.identifier === "chatHistory") {
      prompts.push({ ...history });
      continue;
    }
    const p = byId.get(item.identifier);
    if (!p) continue;
    const worldSlot = p.identifier === "worldInfoBefore" || p.identifier === "worldInfoAfter";
    if (!worldSlot && (p.marker || !p.content?.trim())) continue;
    // Eclipse appends two template functions using macro-encoded EJS delimiters.
    // Preserve the plain prompt prefix and discard only the executable suffix.
    const delimiter = "{{getvar::_ry_to}}{{getvar::_ry_tp}}";
    const prefix = p.content?.split(delimiter, 1)[0] ?? "";
    if (prefix !== p.content && p.content) templates++;
    const template = allowed.get(p.identifier) === prefix;
    if (prefix.includes("<%") && !template) {
      templates++;
      continue;
    }
    if (p.injection_trigger?.length && !p.injection_trigger.includes("normal")) {
      skipped++;
      continue;
    }
    prompts.push({
      identifier: p.identifier,
      template,
      name: (p.name?.trim() || p.identifier).slice(0, 512),
      role: p.role ?? "system",
      content: worldSlot ? "{{" + p.identifier + "}}" : prefix,
      enabled: item.enabled ?? p.enabled ?? true,
      depth: p.injection_position === 1 ? (p.injection_depth ?? 4) : undefined,
      order: p.injection_order ?? 100,
    });
  }
  if (!seen.has("chatHistory")) {
    const post = prompts.findIndex((p) => p.identifier === "jailbreak");
    prompts.splice(post < 0 ? prompts.length : post, 0, { ...history });
  }
  if (
    !prompts.some(
      (p) => !["chatHistory", "worldInfoBefore", "worldInfoAfter"].includes(p.identifier),
    ) ||
    prompts.length > 2000 ||
    prompts.reduce((sum, p) => sum + p.content.length, 0) > 2000000
  )
    throw new Error("Invalid prompt list");

  const sampling: PresetInput["preset"]["sampling"] = {};
  const ignored: string[] = [];
  for (const key of Object.keys(samplingLimits) as Parameter[]) {
    const [min, max] = samplingLimits[key];
    const value = key === "max_tokens" ? (raw.openai_max_tokens ?? raw.max_tokens) : raw[key];
    if (value == null || value === "") continue;
    const number = typeof value === "string" ? Number(value) : value;
    if (
      Number.isFinite(number) &&
      number >= min &&
      number <= max &&
      (!(key === "top_k" || key === "max_tokens") || Number.isInteger(number))
    ) {
      sampling[key] = number;
    } else ignored.push(key);
  }
  const windowSetting = byId
    .get("ry-use-guide")
    ?.content?.match(/^全文保留楼数\s*=\s*(\d{1,4})\s*$/m);
  const scripts = raw.extensions?.tavern_helper?.scripts;
  const useWindow =
    Array.isArray(scripts) &&
    scripts.some(
      (s) =>
        s?.enabled &&
        typeof s.content === "string" &&
        s.content.includes("__RY_HISTORY_WINDOW_V1__"),
    );
  const input: PresetInput = {
    name: (data.name?.trim() || filename.replace(/\.json$/i, "").trim() || "SillyTavern").slice(
      0,
      200,
    ),
    preset: {
      prompts,
      history_window: useWindow && windowSetting ? Number(windowSetting[1]) : undefined,
      rules: importRules(raw.extensions?.regex_scripts),
      books: eclipseBooks(raw.extensions?.tavern_helper?.scripts),
      sampling,
      use_sampling: true,
      user: "作者",
      char: "写作助手",
    },
  };
  return { input, skipped, ignored, templates };
}

export interface DialogueBook {
  name: string;
  enabled: boolean;
  entries: {
    name: string;
    enabled: boolean;
    keys: string[];
    lines: string[];
    count: number;
    cooldown: number;
    order: number;
    era: string;
    slot: "core" | "tail";
  }[];
}

// Eclipse 5 embeds two data tables inside a helper script. Read only its literal
// fields. Never evaluate a script, template, expression or imported regexp.
function eclipseBooks(raw: unknown): DialogueBook[] {
  if (!Array.isArray(raw)) return [];
  const helper = raw.find(
    (s) =>
      s?.enabled === true &&
      typeof s.content === "string" &&
      s.content.includes("const SLOT = '__RY_PRESET_LOREBOOK_V1__'"),
  );
  if (!helper) return [];
  const script: string = helper.content;
  function objects(table: string) {
    const header = "const " + table + " = Object.freeze([";
    const start = script.indexOf(header);
    const end = script.indexOf("\n  ]);", start);
    if (start === -1 || end === -1) return [];
    return script
      .slice(start + header.length, end)
      .split("\n    {")
      .slice(1);
  }
  const books = new Map<string, DialogueBook>();
  for (const obj of objects("BUILTIN_BOOKS")) {
    const id = obj.match(/^ +id: '([^'\n]+)',/m)?.[1];
    const name = obj.match(/^ +name: '([^'\n]+)',/m)?.[1];
    if (id && name) books.set(id, { name, enabled: obj.includes("enabled: true,"), entries: [] });
  }
  for (const obj of objects("BUILTIN_ENTRIES")) {
    const id = obj.match(/^ +bookId: '([^'\n]+)',/m)?.[1];
    const name = obj.match(/^ +name: '([^'\n]+)',/m)?.[1];
    const keys = obj.match(/^ +keys: \[([^\n]*)\],/m)?.[1];
    const block = obj.split("content: [")[1]?.split("].join(")[0];
    const book = id && books.get(id);
    if (!book || !name || !keys || !block) continue;
    const lines = Array.from(block.matchAll(/^ +'([^'\n]+)',?$/gm), (m) => m[1]);
    if (!lines.length) continue;
    book.entries.push({
      name,
      enabled: obj.includes("enabled: true,"),
      keys: Array.from(keys.matchAll(/'([^'\n]+)'/g), (m) => m[1]),
      lines,
      cooldown: Number(obj.match(/cooldownTurns: ([0-6]),/)?.[1] ?? 0),
      order: Number(obj.match(/order: (\d{1,4}),/)?.[1] ?? 100),
      era: obj.match(/era: '(modern|ancient|fantasy|any)'/)?.[1] ?? "any",
      count: Number(obj.match(/sampleCount: (\d+)/)?.[1] ?? 4),
      slot: obj.includes("position: 'before_history'") ? "core" : "tail",
    });
  }
  return Array.from(books.values()).filter((book) => book.entries.length);
}

export interface TavernRegex {
  name: string;
  enabled: boolean;
  placement: (1 | 2)[];
  target: "history" | "display";
  pattern: string;
  replacement: string;
  min_depth?: number;
  max_depth?: number;
}

export async function verifiedTemplates(text: string, hashes: Record<string, string>) {
  const allowed = new Map<string, string>();
  if (!globalThis.crypto?.subtle) return allowed;
  const { prompts } = source.parse(JSON.parse(text.replace(/^\uFEFF/, "")));
  for (const p of prompts) {
    if (!Object.hasOwn(hashes, p.identifier) || !p.content?.includes("<%")) continue;
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(p.content));
    const hex = Array.from(new Uint8Array(digest), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
    if (hex === hashes[p.identifier]) allowed.set(p.identifier, p.content);
  }
  return allowed;
}

const regexScript = z.object({
  scriptName: z.string().max(256),
  disabled: z.boolean().optional(),
  placement: z.array(z.number()),
  promptOnly: z.boolean().optional(),
  markdownOnly: z.boolean().optional(),
  findRegex: z.string().min(1).max(4096),
  replaceString: z.string(),
  minDepth: z.number().int().min(0).max(100000).nullish(),
  maxDepth: z.number().int().min(0).max(100000).nullish(),
  substituteRegex: z.literal(0).optional(),
  trimStrings: z.array(z.string()).max(0).optional(),
});

function importRules(raw: unknown): TavernRegex[] {
  if (!Array.isArray(raw)) return [];
  const rules: TavernRegex[] = [];
  for (const entry of raw.slice(0, 128)) {
    const parsed = regexScript.safeParse(entry);
    if (!parsed.success) continue;
    const r = parsed.data;
    const placement = r.placement.filter((x) => x === 1 || x === 2);
    if (!placement.length || placement.length > 2 || !!r.promptOnly === !!r.markdownOnly) continue;
    let replacement = r.replaceString;
    // Eclipse's two HTML applications require the Tavern parent page.
    // Preserve their matched data using native controls instead of shipping JS.
    if (/<script\b/i.test(replacement)) {
      if (r.markdownOnly && r.findRegex.includes("RyUniStatusPlaceHolder")) replacement = "";
      else if (r.markdownOnly && r.findRegex.includes("<options"))
        replacement = "<details open><summary>选项</summary>$1</details>";
      else continue;
    }
    if (replacement.length > 32768) continue;
    rules.push({
      name: r.scriptName,
      enabled: !r.disabled,
      placement,
      target: r.promptOnly ? "history" : "display",
      pattern: r.findRegex,
      replacement,
      min_depth: r.minDepth ?? undefined,
      max_depth: r.maxDepth ?? undefined,
    });
  }
  return rules;
}

export const rhythms = {
  off: "PARA_RHYTHM_OFF",
  focus: "[FOCUS] 正文按动作和情绪转折分段，长短错落，每段约 30–80 字。",
  short: "[SHORT] 正文用轻快的短段，每段约 45–90 字，每段聚焦一个动作、感受或语气变化。",
  medium: "[MEDIUM] 正文每段约 95–160 字。较长的对白用神态、动作和自然停顿分开。",
  long: "[LONG] 正文每段约 180–300 字，连贯呈现场景细节与人物心理，避免过度换行。",
};
export const mixes = {
  off: "DIALOGUE_MIX_OFF",
  dialogue_heavy: "[DIALOGUE-HEAVY] 正文中对白约占 55%–65%，用交谈和言语交锋推动剧情。",
  balanced: "[BALANCED] 正文对白与动作、心理和环境描写各占约 45%–55%。",
  narration_heavy: "[NARRATION-HEAVY] 正文对白约占 20%–30%，重点描写人物的反应、心理与场景。",
};
export function paceSettings(content: string) {
  return {
    target: content.match(/\bTARGET_HAN\s*=\s*(\d+)/)?.[1] ?? "",
    rhythm:
      content.match(/<PARA_RHYTHM>\s*\[(FOCUS|SHORT|MEDIUM|LONG)\b/i)?.[1].toLowerCase() ?? "off",
    mix:
      content
        .match(/<DIALOGUE_MIX>\s*\[(BALANCED|DIALOGUE-HEAVY|NARRATION-HEAVY)\b/i)?.[1]
        .toLowerCase()
        .replace("-", "_") ?? "off",
  };
}

export function changePace(
  content: string,
  patch: { target?: string; rhythm?: keyof typeof rhythms; mix?: keyof typeof mixes },
) {
  if (patch.target && /^\d{1,5}$/.test(patch.target))
    content = content.replace(/\bTARGET_HAN\s*=\s*\d+/, "TARGET_HAN=" + patch.target);
  if (patch.rhythm)
    content = content.replace(
      /<PARA_RHYTHM>[\s\S]*?<\/PARA_RHYTHM>/,
      "<PARA_RHYTHM>\n" + rhythms[patch.rhythm] + "\n</PARA_RHYTHM>",
    );
  if (patch.mix)
    content = content.replace(
      /<DIALOGUE_MIX>[\s\S]*?<\/DIALOGUE_MIX>/,
      "<DIALOGUE_MIX>\n" + mixes[patch.mix] + "\n</DIALOGUE_MIX>",
    );
  return content;
}

export function backupPreset(input: PresetInput) {
  return JSON.stringify({ openfic_tavern: 1, name: input.name, preset: input.preset });
}

// Backups contain normalized data only. Reject unknown fields before posting
// them, then enforce exact sizes, types and template hashes on the server.
export function readBackup(text: string): PresetInput | undefined {
  const obj = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (obj?.openfic_tavern !== 1) return;
  const check = (item: unknown, allowed: string) => {
    const names = allowed.split(" ");
    if (
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      Object.keys(item).some((key) => !names.includes(key))
    )
      throw Error("Invalid backup");
  };
  const p = obj.preset;
  check(
    p,
    "prompts rules books sampling use_sampling user char reading history_window prefix_cache recall separate_status status_model opening replacements continue_limit",
  );
  check(p.sampling, Object.keys(samplingLimits).join(" "));
  if (p.reading) check(p.reading, "speakers instruction");
  for (const prompt of p.prompts)
    check(prompt, "identifier name role content enabled depth order template");
  for (const rule of p.rules ?? [])
    check(rule, "name pattern enabled target placement replacement min_depth max_depth");
  for (const book of p.books ?? []) {
    check(book, "name enabled entries");
    for (const item of book.entries)
      check(item, "name enabled keys lines count cooldown order era slot");
  }
  return { name: z.string().trim().min(1).max(200).parse(obj.name), preset: p };
}
