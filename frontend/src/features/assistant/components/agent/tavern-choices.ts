// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
export function splitChoices(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) =>
      line
        .trim()
        .replace(
          /^(?:[-*>•]+\s*\**)?(?:(?:(?:选项|分支|指令)\s*[一二三四五六七八九十百\d①-⑩]+|\d+(?=\**\s*[：:.、)）])|[①-⑩]|[A-Za-z](?=[：:.、)）]))\**\s*[:：.、)）]?\s*\**\s*)?/,
          "",
        )
        .replace(/\*{1,2}$/, "")
        .trim(),
    )
    .filter(Boolean);
}
