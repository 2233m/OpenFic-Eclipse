// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import { app } from "electron";
import { existsSync } from "node:fs";
import path from "node:path";

// Only the self-contained edition ships an eclipse-runtime directory. Detect
// it from resources rather than app.getName(), which Electron reads from the
// package.json name ("openfic-desktop") even when productName is overridden.
export function bundledPython(): string | null {
  if (!app.isPackaged) return null;
  const runtimeDir = path.join(process.resourcesPath, "eclipse-runtime");
  if (!existsSync(runtimeDir)) return null;
  const python = path.join(runtimeDir, "bin", "python3.12");
  if (!existsSync(python)) throw new Error("日月版内置运行环境缺失，请重新安装 OpenFic Eclipse。");
  return python;
}
