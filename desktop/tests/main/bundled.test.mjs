// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { registerHooks } from "node:module";
import test from "node:test";

const appState = { isPackaged: true, name: "openfic-desktop" };
const hook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "electron") {
      return {
        url: "data:text/javascript,export const app = globalThis.__bundledAppState;",
        shortCircuit: true,
      };
    }
    return nextResolve(specifier, context);
  },
});
globalThis.__bundledAppState = appState;
const { bundledPython } = await import("../../dist/main/runtime/bundled.js");
hook.deregister();

const originalResourcesPath = Object.getOwnPropertyDescriptor(process, "resourcesPath");

function setResourcesPath(value) {
  Object.defineProperty(process, "resourcesPath", {
    value,
    configurable: true,
  });
}

test.afterEach(() => {
  if (originalResourcesPath) Object.defineProperty(process, "resourcesPath", originalResourcesPath);
  else delete process.resourcesPath;
});

test("bundledPython resolves from resources regardless of app.getName()", (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "openfic-bundled-test-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  setResourcesPath(root);
  appState.isPackaged = true;
  appState.name = "openfic-desktop";

  assert.equal(bundledPython(), null);

  const pythonDir = path.join(root, "eclipse-runtime", "bin");
  mkdirSync(pythonDir, { recursive: true });
  assert.throws(() => bundledPython(), /内置运行环境缺失/);

  const python = path.join(pythonDir, "python3.12");
  writeFileSync(python, "");
  assert.equal(bundledPython(), python);

  appState.name = "OpenFic Eclipse";
  assert.equal(bundledPython(), python);

  appState.isPackaged = false;
  assert.equal(bundledPython(), null);
});
