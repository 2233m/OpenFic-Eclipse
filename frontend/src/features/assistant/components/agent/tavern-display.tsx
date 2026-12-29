// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import { Button, Flex, Text } from "@radix-ui/themes";
import { useQuery } from "@tanstack/react-query";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";

import type { TavernRegex } from "@/features/settings/lib/tavern-preset";
import type { AgentMessage } from "@/lib/agent.types";
import { apiClient } from "@/lib/api-client";

import { useTavernChat, useTavernAppearance } from "../tavern-chat-context";

type Row = { id: string; type: string; content?: string };
const DisplayContext = createContext<{
  rules: TavernRegex[];
  depths: Map<string, number>;
  rows: Row[];
} | null>(null);
export function TavernDisplayProvider({
  messages,
  children,
}: {
  messages: Row[];
  children: ReactNode;
}) {
  const { data } = useQuery({
    queryKey: ["tavern-display"],
    queryFn: async () =>
      (await apiClient.get<TavernRegex[]>("/tavern-presets/active/display")).data,
    staleTime: 30000,
  });
  const value = useMemo(() => {
    if (!data?.length) return null;
    const rows = messages.filter((m) => m.type === "agent_output" || m.type === "user_request");
    return { rules: data, depths: new Map(rows.map((m, i) => [m.id, rows.length - 1 - i])), rows };
  }, [data, messages]);
  return <DisplayContext.Provider value={value}>{children}</DisplayContext.Provider>;
}

// Keep layout and typographic styles in a scriptless document. Copy only
// permitted elements and attributes out of an inert template. No URLs, events,
// navigation, forms, embeds or host-page selectors are inherited.
function safeDocument(output: string, dark: boolean) {
  const allowed = new Set(
    "div span style details summary p br hr b strong i em small pre code ul li ol section article h1 h2 h3 h4 table tr td tbody th thead blockquote".split(
      " ",
    ),
  );
  const template = document.createElement("template");
  template.innerHTML = output.replace(/>\s*\n\s*</g, "><");
  for (const el of template.content.querySelectorAll("*")) {
    if (el.namespaceURI !== "http://www.w3.org/1999/xhtml" || !allowed.has(el.localName)) {
      if (["script", "iframe", "svg", "object", "template"].includes(el.localName)) el.remove();
      else el.replaceWith(...el.childNodes);
      continue;
    }
    for (const a of Array.from(el.attributes)) {
      if (!["class", "style", "open", "dir"].includes(a.name)) el.removeAttribute(a.name);
    }
  }
  return (
    "<!doctype html><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'\"><style>body{margin:0;color:inherit;white-space:pre-wrap;overflow-wrap:anywhere;font:15px/1.75 system-ui}summary{cursor:pointer}html{color-scheme:light dark}.ry-cnt-box{background:#25232d!important;color:#fff!important}details{margin-block:6px}</style>" +
    template.innerHTML +
    "<style>html{color-scheme:" +
    (dark ? "dark" : "light") +
    "}body{display:flow-root;color:" +
    (dark ? "#eae7f0" : "#332a28") +
    "}.ry-cnt-box{border-radius:10px}.ry-cnt-body{padding:12px 15px!important}pre{white-space:pre-wrap}" +
    (dark
      ? ""
      : ".ry-cnt-box,.ry-cnt-card{background:#f9f5ee!important;border-color:#eadfce!important}.ry-cnt-body{color:#392f29!important}.ry-upd-box{background:#292732;border-radius:8px}") +
    "</style>"
  );
}

function Layout({ output }: { output: string }) {
  const ref = useRef<ResizeObserver | null>(null);
  const dark = useTavernAppearance() === "dark";
  const doc = useMemo(() => safeDocument(output, dark), [output, dark]);
  useEffect(() => () => ref.current?.disconnect(), []);
  return (
    <iframe
      title="Eclipse"
      sandbox="allow-same-origin"
      srcDoc={doc}
      style={{ width: "100%", border: 0, display: "block", colorScheme: "inherit" }}
      onLoad={(e) => {
        const frame = e.currentTarget;
        const body = frame.contentDocument?.body;
        if (!body) return;
        ref.current?.disconnect();
        const resize = () => {
          frame.style.height = Math.min(5000, Math.max(28, body.offsetHeight + 6)) + "px";
        };
        ref.current = new ResizeObserver(resize);
        ref.current.observe(body);
        resize();
      }}
    />
  );
}

function StateFields({ value, level = 0 }: { value: unknown; level?: number }) {
  if (value === null || typeof value !== "object") return <span>{String(value ?? "—")}</span>;
  return (
    <div
      style={{
        paddingLeft: level ? 12 : 0,
        borderLeft: level ? "2px solid var(--gray-5)" : undefined,
      }}
    >
      {Object.entries(value).map(([name, item]) =>
        item !== null && typeof item === "object" ? (
          <details
            key={name}
            open={level === 0}
            style={{ marginBlock: 6 }}
          >
            <summary style={{ cursor: "pointer", fontWeight: 500 }}>{name}</summary>
            <StateFields
              value={item}
              level={level + 1}
            />
          </details>
        ) : (
          <div
            key={name}
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(5em, 30%) 1fr",
              gap: 10,
              paddingBlock: 3,
            }}
          >
            <span style={{ color: "var(--gray-11)" }}>{name}</span>
            <StateFields
              value={item}
              level={level + 1}
            />
          </div>
        ),
      )}
    </div>
  );
}

function Choices({ items }: { items: string[] }) {
  const { t } = useTranslation();
  const chat = useTavernChat();
  const [selected, setSelected] = useState<number[]>([]);
  return (
    <Flex
      direction="column"
      gap="2"
      my="3"
    >
      <Text
        size="1"
        color="gray"
      >
        {t("tavern.choices")}
      </Text>
      {items.map((item, i) => (
        <Button
          key={i}
          type="button"
          variant={selected.includes(i) ? "soft" : "surface"}
          color={selected.includes(i) ? "indigo" : "gray"}
          aria-pressed={selected.includes(i)}
          style={{
            justifyContent: "start",
            textAlign: "left",
            height: "auto",
            padding: "8px 10px",
            overflowWrap: "anywhere",
            whiteSpace: "pre-wrap",
            lineHeight: 1.55,
          }}
          onClick={() =>
            setSelected((prev) => (prev.includes(i) ? prev.filter((n) => n !== i) : [...prev, i]))
          }
        >
          <Text
            size="1"
            color="indigo"
          >
            {i + 1}
          </Text>
          {item}
        </Button>
      ))}
      {selected.length > 0 && (
        <Button
          size="1"
          variant="soft"
          onClick={async () => {
            const draft = selected.map((i) => items[i]).join("\n");
            if (chat) chat.insert(draft);
            else await navigator.clipboard.writeText(draft);
            setSelected([]);
          }}
        >
          {t(chat ? "tavern.insert" : "common.copy")} · {selected.length}
        </Button>
      )}
    </Flex>
  );
}

function Status({ rows, depth }: { rows: Row[]; depth: number }) {
  const chat = useTavernChat();
  const anchor = rows.at(-depth - 1)?.id;
  const path = chat?.sessionId
    ? "/tavern-presets/state/" +
      encodeURIComponent(chat.projectId) +
      "/" +
      encodeURIComponent(chat.sessionId)
    : "";
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const blocks = useMemo(
    () =>
      open
        ? rows
            .slice(0, rows.length - depth)
            .flatMap((m) =>
              m.type === "agent_output"
                ? (m.content?.match(
                    /<(?:RyUniUpdate|UpdateVariable)\b[^>]*>[\s\S]*?<\/(?:RyUniUpdate|UpdateVariable)\s*>/gi,
                  ) ?? [])
                : [],
            )
        : [],
    [open, rows, depth],
  );
  const state = useQuery({
    queryKey: ["tavern-state", path, anchor, blocks],
    enabled: open,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      if (path && anchor) {
        try {
          return (await apiClient.get(path, { params: { anchor } })).data.state;
        } catch (error) {
          if ((error as { response?: { status?: number } }).response?.status !== 404) throw error;
        }
      }
      return (await apiClient.post("/tavern-presets/compatibility/state", blocks)).data;
    },
  });
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary style={{ cursor: "pointer" }}>
        <Text
          size="2"
          color="indigo"
        >
          {t("tavern.state")}
        </Text>
      </summary>
      <div
        style={{
          marginBlock: 8,
          padding: 10,
          background: "var(--gray-2)",
          borderRadius: 8,
          fontSize: 13,
          whiteSpace: "pre-wrap",
          overflowWrap: "anywhere",
          maxHeight: 360,
          overflow: "auto",
        }}
      >
        {state.isError ? (
          t("tavern.loadFailed")
        ) : state.isPending ? (
          "…"
        ) : Object.keys(state.data).length ? (
          <StateFields value={state.data} />
        ) : (
          t("tavern.noState")
        )}
      </div>
    </details>
  );
}

export function TavernDisplay({
  placement = 2,
  message,
  children,
}: {
  placement?: 1 | 2;
  message: AgentMessage;
  children: ReactNode;
}) {
  const context = useContext(DisplayContext);
  const text = message.content ?? "";
  const depth = context?.depths.get(message.id) ?? 0;
  const rules = context?.rules;
  const applicable = useMemo(
    () =>
      rules?.filter(
        (r) =>
          r.placement.includes(placement) &&
          depth >= (r.min_depth ?? 0) &&
          depth <= (r.max_depth ?? Infinity),
      ),
    [rules, depth, placement],
  );
  const [result, setResult] = useState<{
    text: string;
    output: string;
    choices: string[];
    rules: TavernRegex[];
  } | null>(null);
  const [original, setOriginal] = useState(false);
  const { t } = useTranslation();
  useEffect(() => {
    if (!applicable?.length || message.isStreaming || !text || text.length > 200000) return;
    const worker = new Worker(new URL("./tavern-display.worker.ts", import.meta.url), {
      type: "module",
    });
    const expire = window.setTimeout(() => worker.terminate(), 500);
    worker.onmessage = ({ data }) => {
      setResult({ text, ...data, rules: applicable });
      worker.terminate();
      clearTimeout(expire);
    };
    worker.postMessage({ text, rules: applicable });
    return () => {
      worker.terminate();
      clearTimeout(expire);
    };
  }, [text, applicable, message.isStreaming]);
  if (
    !context ||
    !result ||
    result.text !== text ||
    result.rules !== applicable ||
    result.output === text ||
    message.isStreaming
  )
    return children;
  return (
    <>
      {original ? (
        children
      ) : result.output.includes("<") ? (
        <Layout output={result.output} />
      ) : (
        <div style={{ whiteSpace: "pre-wrap" }}>{result.output}</div>
      )}
      {!original && placement === 2 && result.choices.length > 0 && (
        <Choices
          key={text}
          items={result.choices}
        />
      )}
      {!original &&
        placement === 2 &&
        /<RyUniStatusPlaceHolder\b/i.test(text) &&
        applicable.some(
          (r) => r.pattern.includes("RyUniStatusPlaceHolder") && r.max_depth === 3,
        ) && (
          <Status
            rows={context.rows}
            depth={depth}
          />
        )}
      <Button
        variant="ghost"
        color="gray"
        size="1"
        mt="2"
        onClick={() => setOriginal(!original)}
      >
        {t(original ? "tavern.formatted" : "tavern.original")}
      </Button>
    </>
  );
}
