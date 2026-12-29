// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import { useThemeContext } from "@radix-ui/themes";
import { createContext, useContext } from "react";
export const themes = ["auto", "dark", "light"] as const;
export type Appearance = (typeof themes)[number];
export type Chat = {
  projectId: string;
  sessionId: string;
  insert: (text: string) => void;
};
export const ChatContext = createContext<
  (Chat & { appearance: Appearance; setAppearance: (v: Appearance) => void }) | null
>(null);
export function useTavernChat() {
  return useContext(ChatContext);
}
export function useTavernAppearance() {
  const theme = useThemeContext();
  const chat = useTavernChat();
  return chat && chat.appearance !== "auto"
    ? chat.appearance
    : theme.appearance === "dark"
      ? "dark"
      : "light";
}
