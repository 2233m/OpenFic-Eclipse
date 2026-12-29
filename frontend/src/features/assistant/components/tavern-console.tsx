// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import {
  Badge,
  Button,
  Dialog,
  Flex,
  IconButton,
  Text,
  Switch,
  TextArea,
  Theme,
  Tooltip,
} from "@radix-ui/themes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  MessagesSquare,
  ScanText,
  SunMoon,
  Pin,
  PinOff,
  GripHorizontal,
} from "lucide-react";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";

import { ModelIdSelect, type ModelIdSelectOption } from "@/components/model-id-select";
import { SimpleSelect } from "@/components/select";
import { showErrorToast, toast } from "@/components/toast";
import { apiClient, createWorldInfoEntry, fetchWorldInfoByProject } from "@/lib/api-client";

import { ThemeSelector } from "./tavern-chat";
import { useTavernAppearance } from "./tavern-chat-context";

const slots = ["ai", "ming", "ri", "yue"] as const;
type Slot = (typeof slots)[number];
type Message = { role: "user" | "assistant" | "system"; content: string; source?: string };
type Preview = {
  preset: string | null;
  eligible: number;
  triggered: string[];
  included: number;
  matches: number;
  characters: number;
  messages: Message[];
};
const modes = [
  "preview",
  "companion",
  "summary",
  "outline",
  "character",
  "persona",
  "rewrite",
] as const;
type Mode = (typeof modes)[number];
interface Props {
  sessionId: string;
  projectId: string;
  modelId: string;
  models: ModelIdSelectOption[];
  getInput: () => string;
  insert: (text: string) => void;
  inputTokens: number;
  cacheTokens: number;
}

export function TavernConsole({
  sessionId,
  projectId,
  modelId,
  models,
  getInput,
  insert,
  inputTokens,
  cacheTokens,
}: Props) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [floating, setFloating] = useState(false);
  const [slot, setSlot] = useState<Slot>("ai");
  const [personas, setPersonas] = useState<Partial<Record<Slot, string>>>({});
  const persona = personas[slot] ?? t("tavern.persona_" + slot);
  const appearance = useTavernAppearance();
  const [mode, setMode] = useState<Mode>("preview");
  const [model, setModel] = useState("");
  const thread = mode === "companion" ? slot : mode;
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const draft = drafts[thread] ?? "";
  const setDraft = (text: string) => setDrafts((prev) => ({ ...prev, [thread]: text }));
  const [inspected, setInspected] = useState("");
  const [preview, setPreview] = useState<Preview>();
  const [turns, setTurns] = useState<Partial<Record<Mode | Slot, Message[]>>>({});
  const messages = turns[thread] ?? [];
  const last = messages.at(-1)?.content;
  const [memories, setMemories] = useState<Partial<Record<Slot, string>>>({});
  const [autoMemory, setAutoMemory] = useState(false);
  const memory = memories[slot] ?? "";
  function updateMemory(value: string) {
    setMemories((prev) => ({ ...prev, [slot]: value }));
  }
  async function compact() {
    const result = await apiClient.post(
      "/tavern-presets/chat/workbench",
      {
        mode: "memory",
        project_id: projectId,
        model_id: model || modelId,
        memory,
        messages: [...messages.slice(0, -2), { role: "user", content: t("tavern.summarize") }],
      },
      { timeout: 300000 },
    );
    const summary = result.data.content?.trim();
    if (!summary) throw Error(t("tavern.failed"));
    const next = summary.slice(0, 8000);
    const retained = messages.slice(-2);
    updateMemory(next);
    setTurns((prev) => ({ ...prev, [slot]: retained }));
    return { memory: next, retained };
  }
  const summarize = useMutation({
    mutationFn: compact,
    onError: (e) => showErrorToast(t("tavern.failed"), e),
  });
  const run = useMutation({
    mutationFn: async () => {
      const input: Message = { role: "user", content: draft };
      const context =
        mode === "companion" && autoMemory && messages.length >= 40
          ? await compact()
          : { memory, retained: messages };
      const rows = mode === "companion" ? [...context.retained.slice(-40), input] : [input];
      const result = await apiClient.post(
        "/tavern-presets/chat/workbench",
        {
          project_id: projectId,
          preview_session_id:
            mode === "preview" && sessionId && inspected === sessionId ? sessionId : undefined,
          mode,
          model_id: model || modelId,
          messages: rows,
          persona: mode === "companion" ? persona : undefined,
          memory: mode === "companion" ? context.memory : undefined,
        },
        { timeout: 300000 },
      );
      if (mode === "preview") setPreview(result.data);
      else {
        setTurns((prev) => ({
          ...prev,
          [thread]: [...rows, { role: "assistant", content: result.data.content }],
        }));
        setDraft("");
      }
    },
    onError: (e) => showErrorToast(t("tavern.failed"), e),
  });
  const save = useMutation({
    mutationFn: async () => {
      const world = await fetchWorldInfoByProject(projectId);
      if (!last) return;
      await createWorldInfoEntry(world.id, {
        name: t("tavern." + mode) + " " + new Date().toLocaleString(),
        content: last,
        isEnabled: true,
      });
      await client.invalidateQueries({ queryKey: ["world-info-entries", world.id] });
      toast.success(t("tavern.stored"));
    },
    onError: (e) => showErrorToast(t("settings.saveFailed"), e),
  });
  const busy = run.isPending || save.isPending || summarize.isPending;
  const title = (
    <Flex
      align="center"
      gap="2"
    >
      <SunMoon size={20} />
      {t("tavern.console")}
    </Flex>
  );
  const panel = (
    <Theme
      appearance={appearance}
      accentColor="indigo"
      data-independent-theme=""
      asChild
    >
      <div
        style={{
          background: appearance === "dark" ? "#201f2b" : "#fdfbf8",
          colorScheme: appearance,
          color: "var(--gray-12)",
          borderRadius: 12,
          padding: 12,
        }}
      >
        <Flex
          align="center"
          justify="between"
          mb="2"
        >
          {floating ? <strong>{title}</strong> : <Dialog.Title mb="0">{title}</Dialog.Title>}
          <Button
            size="1"
            color="gray"
            variant="soft"
            onClick={() => setFloating(!floating)}
          >
            {floating ? <PinOff size={14} /> : <Pin size={14} />}
            {t(floating ? "tavern.dock" : "tavern.float")}
          </Button>
        </Flex>
        {floating ? (
          <Text
            size="2"
            color="gray"
          >
            {t("tavern.consoleHint")}
          </Text>
        ) : (
          <Dialog.Description
            size="2"
            color="gray"
          >
            {t("tavern.consoleHint")}
          </Dialog.Description>
        )}
        <Flex
          wrap="wrap"
          gap="2"
          mt="3"
          mb="3"
        >
          <ThemeSelector />
          <Badge color="gray">
            {t("tavern.cache")} {cacheTokens.toLocaleString()} / {inputTokens.toLocaleString()}{" "}
            {inputTokens > 0 ? " · " + Math.round((100 * cacheTokens) / inputTokens) + "%" : ""}
          </Badge>
        </Flex>
        {sessionId && (
          <StateEditor
            key={sessionId}
            projectId={projectId}
            sessionId={sessionId}
          />
        )}
        <Flex
          direction="column"
          gap="3"
        >
          <SimpleSelect
            value={mode}
            disabled={busy}
            onChange={(v) => setMode(v as Mode)}
            options={modes.map((value) => ({ value, label: t("tavern." + value) }))}
          />
          {mode === "preview" && sessionId && (
            <Text
              as="label"
              size="2"
            >
              <Switch
                size="1"
                disabled={busy}
                checked={inspected === sessionId}
                onCheckedChange={(on) => {
                  setInspected(on ? sessionId : "");
                  setPreview(undefined);
                }}
              />{" "}
              {t("tavern.includeSession")}
            </Text>
          )}
          {mode !== "preview" && (
            <ModelIdSelect
              value={model || modelId}
              models={models}
              onChange={setModel}
              disabled={busy}
            />
          )}
          {mode === "companion" && (
            <>
              <Flex
                wrap="wrap"
                gap="2"
              >
                {slots.map((key) => (
                  <Button
                    size="1"
                    key={key}
                    color={slot === key ? "indigo" : "gray"}
                    variant={slot === key ? "solid" : "soft"}
                    aria-pressed={slot === key}
                    disabled={busy}
                    onClick={() => setSlot(key)}
                  >
                    {t("tavern.slot_" + key)} · {(turns[key]?.length ?? 0) / 2}
                  </Button>
                ))}
              </Flex>
              <details>
                <summary style={{ cursor: "pointer", fontSize: 13 }}>
                  {t("tavern.companionPersona")} ·{" "}
                  {messages.reduce((n, m) => n + m.content.length, 0)} {t("tavern.historyChars")}
                </summary>
                <TextArea
                  style={{ marginTop: 8 }}
                  disabled={busy}
                  value={persona}
                  rows={3}
                  maxLength={4000}
                  onChange={(e) => setPersonas({ ...personas, [slot]: e.target.value })}
                />
                <Button
                  variant="ghost"
                  size="1"
                  mt="2"
                  disabled={busy}
                  onClick={() => setPersonas({ ...personas, [slot]: undefined })}
                >
                  {t("tavern.defaultPersona")}
                </Button>
                <Flex
                  direction="column"
                  gap="2"
                  mt="3"
                >
                  <Text size="2">{t("tavern.memory")}</Text>
                  <TextArea
                    rows={3}
                    value={memory}
                    maxLength={8000}
                    disabled={busy}
                    onChange={(e) => updateMemory(e.target.value)}
                  />
                  <Text
                    size="1"
                    color="gray"
                  >
                    {t("tavern.memoryCost")}
                  </Text>
                  <Text
                    as="label"
                    size="2"
                  >
                    <Switch
                      size="1"
                      checked={autoMemory}
                      disabled={busy}
                      onCheckedChange={setAutoMemory}
                    />{" "}
                    {t("tavern.autoMemory")}
                  </Text>
                  <Button
                    size="1"
                    variant="soft"
                    loading={summarize.isPending}
                    disabled={busy || messages.length < 4 || (!model && !modelId)}
                    onClick={() => summarize.mutate()}
                  >
                    {t("tavern.summarize")}
                  </Button>
                </Flex>
              </details>
            </>
          )}
          {mode !== "preview" && messages.length > 0 && (
            <Flex
              direction="column"
              gap="2"
              ref={(node) => {
                if (node) node.scrollTop = node.scrollHeight;
              }}
              style={{ maxHeight: "35vh", overflow: "auto" }}
            >
              {messages.map((m, i) => (
                <div
                  key={i}
                  style={{
                    padding: 12,
                    borderRadius: 8,
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    fontSize: 14,
                    background: m.role === "user" ? "var(--accent-3)" : "var(--gray-3)",
                  }}
                >
                  {m.content}
                </div>
              ))}
            </Flex>
          )}
          <TextArea
            resize="vertical"
            rows={4}
            maxLength={100000}
            value={draft}
            placeholder={t(mode === "preview" ? "tavern.checkHint" : "tavern.writeHint")}
            disabled={busy}
            onChange={(e) => {
              setDraft(e.target.value);
              setPreview(undefined);
            }}
          />
          <Flex
            wrap="wrap"
            justify="between"
            gap="2"
          >
            <Button
              variant="soft"
              color="gray"
              disabled={busy}
              onClick={() => {
                setTurns((p) => ({ ...p, [thread]: [] }));
                if (mode === "companion") updateMemory("");
                setDraft("");
                setPreview(undefined);
              }}
            >
              {t("tavern.clear")}
            </Button>
            <Button
              loading={run.isPending}
              disabled={busy || !draft.trim() || (mode !== "preview" && !model && !modelId)}
              onClick={() => run.mutate()}
            >
              {mode === "preview" ? <ScanText size={15} /> : <MessagesSquare size={15} />}
              {t(mode === "preview" ? "tavern.preview" : "tavern.generate")}
            </Button>
          </Flex>
          {mode === "preview" && preview && (
            <>
              <Flex
                gap="2"
                wrap="wrap"
              >
                <Badge>{preview.preset ?? t("tavern.off")}</Badge>
                {preview.included > 0 && (
                  <Badge color="indigo">{t("tavern.included", { n: preview.included })}</Badge>
                )}
                <Badge color="green">
                  {t("tavern.matches", { n: preview.matches, total: preview.eligible })}
                </Badge>
                <Badge color="gray">{t("tavern.chars", { n: preview.characters })}</Badge>
              </Flex>
              {preview.triggered?.length > 0 && (
                <details style={{ fontSize: 13 }}>
                  <summary style={{ cursor: "pointer" }}>{t("tavern.triggered")}</summary>
                  <div
                    style={{
                      maxHeight: "24vh",
                      overflow: "auto",
                      overflowWrap: "anywhere",
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {preview.triggered.map((text, i) => (
                      <p
                        style={{ padding: 10, borderRadius: 8, background: "var(--gray-2)" }}
                        key={i}
                      >
                        {text}
                      </p>
                    ))}
                  </div>
                </details>
              )}
              <div style={{ maxHeight: "36vh", overflow: "auto" }}>
                {preview.messages.map((m, i) => (
                  <details
                    key={i}
                    style={{
                      fontSize: 13,
                      paddingBlock: 6,
                      borderBottom: "1px solid var(--gray-5)",
                    }}
                  >
                    <summary style={{ cursor: "pointer", overflowWrap: "anywhere" }}>
                      <Badge color="gray">{m.role}</Badge> {m.content.slice(0, 36)}
                      {m.content.length > 36 ? "…" : ""}
                    </summary>
                    <div
                      style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", paddingBlock: 8 }}
                    >
                      {m.content}
                    </div>
                  </details>
                ))}
              </div>
            </>
          )}
          {mode !== "preview" && (
            <Text
              size="1"
              color="gray"
            >
              {t("tavern.bill")}
            </Text>
          )}
          <Flex
            justify="end"
            gap="2"
            wrap="wrap"
          >
            {last && mode !== "preview" && (
              <>
                <Button
                  variant="soft"
                  disabled={busy}
                  onClick={() => {
                    insert(last);
                    setOpen(false);
                  }}
                >
                  {t("tavern.insert")}
                </Button>
                <Button
                  variant="soft"
                  disabled={busy}
                  onClick={() => save.mutate()}
                  loading={save.isPending}
                >
                  <BookOpen size={15} />
                  {t("tavern.store")}
                </Button>
              </>
            )}

            <Button
              variant="soft"
              color="gray"
              onClick={() => setOpen(false)}
            >
              {t("common.close")}
            </Button>
          </Flex>
        </Flex>
      </div>
    </Theme>
  );
  return (
    <Dialog.Root
      open={open && !floating}
      onOpenChange={(v) => {
        if (v && !draft && mode !== "companion") setDraft(getInput());
        setOpen(v);
      }}
    >
      <Tooltip content={t("tavern.console")}>
        <Dialog.Trigger>
          <IconButton
            size="1"
            color="gray"
            variant="ghost"
            aria-label={t("tavern.console")}
          >
            <SunMoon size={16} />
          </IconButton>
        </Dialog.Trigger>
      </Tooltip>
      {floating ? (
        open && <FloatingConsole onClose={() => setOpen(false)}>{panel}</FloatingConsole>
      ) : (
        <Dialog.Content
          maxWidth="610px"
          style={{ padding: 0 }}
        >
          {panel}
        </Dialog.Content>
      )}
    </Dialog.Root>
  );
}

function FloatingConsole({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const { t } = useTranslation();
  const appearance = useTavernAppearance();
  const [position, setPosition] = useState<{ left: number; top: number }>();
  const [offset, setOffset] = useState<{ x: number; y: number }>();
  return createPortal(
    <div
      role="dialog"
      aria-label={t("tavern.console")}
      style={{
        position: "fixed",
        zIndex: 60,
        width: "min(430px, 94vw)",
        ...(position
          ? {
              left: "min(" + position.left + "px, 100vw - min(430px, 94vw) - 2px)",
              top: "min(" + position.top + "px, 100dvh - 180px)",
            }
          : { right: "min(16px,3vw)", bottom: 20 }),
        borderRadius: 14,
        background: appearance === "dark" ? "#201f2b" : "#fdfbf8",
        color: appearance === "dark" ? "#dad7f0" : "#30293e",
        boxShadow: "0 10px 54px #0003",
        border: "1px solid var(--gray-a5)",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          touchAction: "none",
          cursor: "move",
          display: "flex",
          justifyContent: "center",
          padding: 3,
          background: appearance === "dark" ? "#302f40" : "#f2eee8",
        }}
        onPointerDown={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          e.currentTarget.setPointerCapture(e.pointerId);
          setOffset({ x: e.clientX - rect.left, y: e.clientY - rect.top });
        }}
        onPointerMove={(e) => {
          if (!offset || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          setPosition({
            left: Math.max(
              0,
              Math.min(innerWidth - e.currentTarget.offsetWidth, e.clientX - offset.x),
            ),
            top: Math.max(0, Math.min(innerHeight - 180, e.clientY - offset.y)),
          });
        }}
        onLostPointerCapture={() => setOffset(undefined)}
      >
        <GripHorizontal size={16} />
      </div>
      <div
        style={{
          overflow: "auto",
          maxHeight: position ? "max(150px, 100dvh - " + (position.top + 30) + "px)" : "80dvh",
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") onClose();
        }}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}

interface Snapshot {
  anchor: string | null;
  modified: boolean;
  state: Record<string, unknown>;
}
function StateEditor({ projectId, sessionId }: { projectId: string; sessionId: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const path =
    "/tavern-presets/state/" + encodeURIComponent(projectId) + "/" + encodeURIComponent(sessionId);
  const client = useQueryClient();
  const snapshot = useQuery({
    queryKey: [path],
    queryFn: async () => (await apiClient.get<Snapshot>(path)).data,
    enabled: open && draft === null,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const save = useMutation({
    mutationFn: async (reset: boolean) => {
      const state = reset ? null : JSON.parse(draft ?? "");
      if (!reset && (!state || Array.isArray(state) || typeof state !== "object"))
        throw Error(t("tavern.invalidState"));
      return (await apiClient.put<Snapshot>(path, { anchor: snapshot.data?.anchor, state })).data;
    },
    onSuccess: (value) => {
      client.setQueryData([path], value);
      void client.invalidateQueries({ queryKey: ["tavern-state", path] });
      setDraft(null);
      toast.success(t("settings.saved"));
    },
    onError: (error) => showErrorToast(t("tavern.invalidState"), error),
  });
  return (
    <details
      style={{ marginBottom: 12 }}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary style={{ cursor: "pointer", fontSize: 14 }}>{t("tavern.editState")}</summary>
      {open && (
        <Flex
          direction="column"
          gap="2"
          mt="2"
        >
          <Text
            size="1"
            color="gray"
          >
            {t("tavern.stateHint")}
          </Text>
          {snapshot.isError ? (
            <Text color="red">{t("tavern.loadFailed")}</Text>
          ) : snapshot.isPending ? (
            "…"
          ) : !snapshot.data.anchor ? (
            <Text size="2">{t("tavern.noState")}</Text>
          ) : (
            <>
              <TextArea
                rows={8}
                resize="vertical"
                value={draft ?? JSON.stringify(snapshot.data.state, null, 2)}
                onChange={(e) => setDraft(e.target.value)}
                disabled={save.isPending}
              />
              <Flex
                gap="2"
                wrap="wrap"
              >
                {snapshot.data.modified && (
                  <Button
                    size="1"
                    variant="soft"
                    color="gray"
                    onClick={() => save.mutate(true)}
                    disabled={save.isPending}
                  >
                    {t("tavern.resetState")}
                  </Button>
                )}
                <Button
                  size="1"
                  color="gray"
                  variant="soft"
                  disabled={draft === null || save.isPending}
                  onClick={() => setDraft(null)}
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  size="1"
                  onClick={() => save.mutate(false)}
                  disabled={draft === null || save.isPending}
                >
                  {t("common.save")}
                </Button>
              </Flex>
            </>
          )}
        </Flex>
      )}
    </details>
  );
}
