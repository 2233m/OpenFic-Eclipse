// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import assert from "node:assert/strict";
import test from "node:test";

import { parseTavernPreset } from "./tavern-preset.ts";

const main = { identifier: "main", content: "Hi {{user}}", role: "system" };
const tail = {
  identifier: "style",
  content: "Brief",
  role: "assistant",
  injection_position: 1,
  injection_depth: 0,
  injection_order: 5,
};

test("current global order wins and no provider or extension data survives import", () => {
  const data = {
    prompts: [main, tail, { identifier: "unused", content: "old" }],
    prompt_order: [
      { character_id: 100000, order: [{ identifier: "unused", enabled: true }] },
      {
        character_id: "100001",
        order: [
          { identifier: "style", enabled: false },
          { identifier: "chatHistory" },
          { identifier: "main", enabled: true },
        ],
      },
    ],
    temperature: 0,
    top_p: 0.7,
    top_k: 1000,
    openai_max_tokens: 350,
    reverse_proxy: "secret",
    proxy_password: "secret",
    custom_include_headers: "secret",
    extensions: { script: "secret" },
  };
  const result = parseTavernPreset("\uFEFF" + JSON.stringify(data), "Demo.json");
  const { prompts, sampling } = result.input.preset;
  assert.equal(result.input.name, "Demo");
  assert.deepEqual(
    prompts.map((p) => p.identifier),
    ["style", "chatHistory", "main"],
  );
  assert.equal(prompts[0].enabled, false);
  assert.equal(prompts[0].depth, 0);
  assert.equal(prompts[0].order, 5);
  assert.equal(prompts[0].role, "assistant");
  assert.deepEqual(sampling, { temperature: 0, top_p: 0.7, max_tokens: 350 });
  assert.deepEqual(result.ignored, ["top_k"]);
  assert.ok(!JSON.stringify(result).includes("secret"));
});

test("flat and missing order keep history and exclude unsupported triggers and markers", () => {
  const prompts = [
    main,
    { identifier: "worldInfoBefore", marker: true },
    { identifier: "quiet", content: "skip", injection_trigger: ["quiet"] },
    { identifier: "jailbreak", content: "after" },
  ];
  for (const order of [undefined, prompts.map((p) => ({ identifier: p.identifier }))]) {
    const result = parseTavernPreset(JSON.stringify({ prompts, prompt_order: order }), "demo.json");
    assert.deepEqual(
      result.input.preset.prompts.map((p) => p.identifier),
      ["main", "worldInfoBefore", "chatHistory", "jailbreak"],
    );
    assert.equal(result.skipped, 1);
  }
});

test("invalid JSON, unrelated files, duplicate IDs and empty presets fail import", () => {
  for (const text of [
    "{",
    "{}",
    '{"entries":[]}',
    '{"prompts":[]}',
    JSON.stringify({ prompts: [main, main] }),
    JSON.stringify({ prompts: [{ identifier: "chatHistory" }] }),
  ]) {
    assert.throws(() => parseTavernPreset(text, "invalid.json"));
  }
});

test("Eclipse template blocks are excluded while the plain text and world slots remain", () => {
  const data = {
    prompts: [
      { identifier: "worldInfoBefore", marker: true },
      { identifier: "main", content: "intro{{getvar::_ry_to}}{{getvar::_ry_tp}}/*ry_m1*/bad" },
      { identifier: "ejs", content: "<%_ bad %>" },
      { identifier: "worldInfoAfter", marker: true },
    ],
  };
  const { input, templates } = parseTavernPreset(JSON.stringify(data), "eclipse.json");
  assert.deepEqual(
    input.preset.prompts.map((p) => p.content),
    ["{{worldInfoBefore}}", "intro", "{{worldInfoAfter}}", ""],
  );
  assert.equal(templates, 2);
});

test("history and display rules preserve flags and depth but never import embedded apps", () => {
  const rule = {
    scriptName: "history",
    placement: [2],
    findRegex: "/hello/ig",
    replaceString: "",
    promptOnly: true,
    minDepth: 1,
  };
  const data = {
    prompts: [main],
    extensions: {
      regex_scripts: [
        rule,
        {
          ...rule,
          promptOnly: false,
          markdownOnly: true,
          disabled: true,
          findRegex: "/<options>(.*)/g",
          replaceString: "<script>secret</script>",
        },
        { ...rule, replaceString: "<script>secret</script>" },
      ],
    },
  };
  const { input } = parseTavernPreset(JSON.stringify(data), "example.json");
  assert.equal(input.preset.rules?.length, 2);
  assert.equal(input.preset.rules?.[0].min_depth, 1);
  assert.equal(input.preset.rules?.[1].enabled, false);
  assert.equal(input.preset.rules?.[1].target, "display");
  assert.ok(!JSON.stringify(input).includes("secret"));
});

test("template identity must match its full content", async () => {
  const { verifiedTemplates } = await import("./tavern-preset.ts");
  const { createHash } = await import("node:crypto");
  const content = "<%= userName %>";
  const text = JSON.stringify({ prompts: [main, { identifier: "example", content }] });
  const allowed = await verifiedTemplates(text, {
    example: createHash("sha256").update(content).digest("hex"),
  });
  assert.equal(parseTavernPreset(text, "example", allowed).input.preset.prompts[1].template, true);
  assert.equal(
    parseTavernPreset(text.replace("userName", "other"), "example", allowed).templates,
    1,
  );
});

import { splitChoices } from "../../assistant/components/agent/tavern-choices.ts";
import { backupPreset, readBackup, paceSettings, changePace } from "./tavern-preset.ts";
test("restore normalized settings while excluding connection fields", () => {
  const { input } = parseTavernPreset(JSON.stringify({ prompts: [main] }), "fiction.json");
  input.preset.reading = { speakers: ["ming", "ri"], instruction: "聊人物" };
  const saved = backupPreset(input);
  assert.deepEqual(readBackup(saved), JSON.parse(JSON.stringify(input)));
  const unsafe = JSON.parse(saved);
  unsafe.preset.prompts[0].api_key = "test";
  assert.throws(() => readBackup(JSON.stringify(unsafe)));
});
test("change just the selected rhythm blocks", () => {
  const body =
    "TARGET_HAN=1500\n<PARA_RHYTHM>\nPARA_RHYTHM_OFF\n</PARA_RHYTHM>\n<DIALOGUE_MIX>\nDIALOGUE_MIX_OFF\n</DIALOGUE_MIX>\nother";
  const updated = changePace(body, { target: "800", rhythm: "short", mix: "dialogue_heavy" });
  assert.deepEqual(paceSettings(updated), {
    target: "800",
    rhythm: "short",
    mix: "dialogue_heavy",
  });
  assert.equal(changePace(updated, { target: "1500", rhythm: "off", mix: "off" }), body);
});
test("separate numbered choices without changing the reply", () => {
  assert.deepEqual(splitChoices("**选项一：** 看海\n2.  听风\n\n- **分支3：** 等候"), [
    "看海",
    "听风",
    "等候",
  ]);
});
