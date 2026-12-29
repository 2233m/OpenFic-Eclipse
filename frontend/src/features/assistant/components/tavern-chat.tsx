// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import {
  themes,
  ChatContext,
  useTavernChat,
  type Chat,
  type Appearance,
} from "./tavern-chat-context";
const storageKey = "openfic.eclipse.theme";

export function TavernChat({ children, ...chat }: Chat & { children: ReactNode }) {
  const [appearance, update] = useState<Appearance>(() => {
    try {
      return themes.find((v) => v === localStorage.getItem(storageKey)) ?? "auto";
    } catch {
      return "auto";
    }
  });
  function setAppearance(v: Appearance) {
    update(v);
    try {
      localStorage.setItem(storageKey, v);
    } catch {
      /* Optional local preference. */
    }
  }
  return (
    <ChatContext.Provider value={{ ...chat, appearance, setAppearance }}>
      {children}
    </ChatContext.Provider>
  );
}
export function ThemeSelector() {
  const { t } = useTranslation();
  const chat = useTavernChat();
  if (!chat) return null;
  return (
    <div style={{ display: "flex", gap: 3 }}>
      {themes.map((v) => (
        <button
          key={v}
          type="button"
          aria-pressed={chat.appearance === v}
          onClick={() => chat.setAppearance(v)}
          style={{
            cursor: "pointer",
            fontSize: 12,
            padding: "4px 8px",
            borderRadius: 6,
            border: 0,
            background: chat.appearance === v ? "var(--indigo-4)" : "transparent",
            color: chat.appearance === v ? "var(--indigo-11)" : "var(--gray-11)",
          }}
        >
          {t("tavern.theme_" + v)}
        </button>
      ))}
    </div>
  );
}
