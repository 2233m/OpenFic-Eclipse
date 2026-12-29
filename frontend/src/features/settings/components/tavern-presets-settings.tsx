// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import {
  Badge,
  Box,
  Button,
  Flex,
  IconButton,
  Switch,
  Text,
  TextArea,
  TextField,
} from "@radix-ui/themes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, BookMarked, FileDown, FileUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";

import { ConfirmDialog, Spinner } from "@/components";
import { ModelIdSelect } from "@/components/model-id-select";
import { SimpleSelect } from "@/components/select";
import { showErrorToast, toast } from "@/components/toast";
import { apiClient } from "@/lib/api-client";
import { useLlmModelOptions } from "@/lib/use-llm-model-options";

import {
  backupPreset,
  readBackup,
  paceSettings,
  changePace,
  mixes,
  rhythms,
  verifiedTemplates,
  parseTavernPreset,
  type PresetInput,
  type TavernPrompt,
} from "../lib/tavern-preset";
import { AgentSettingsLockNotice } from "./agent-settings-lock-notice";
import { EclipseControls } from "./eclipse-controls";

import "./tavern-presets-settings.css";

const path = "/tavern-presets";
const key = ["tavern-presets"];
interface Library {
  items: { id: string; name: string }[];
  active_id: string | null;
}

export function TavernPresetsSettings({
  locked,
  loadingLock,
}: {
  locked: boolean;
  loadingLock: boolean;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const file = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState<{ id: string; value: PresetInput } | null>(null);
  const draft = editing?.value;
  const [deleting, setDeleting] = useState(false);
  const library = useQuery({
    queryKey: key,
    queryFn: async () => (await apiClient.get<Library>(path)).data,
  });
  const items = library.data?.items ?? [];
  const active = items.find((item) => item.id === library.data?.active_id);
  const id = editing?.id ?? (items.find((item) => item.id === selected) ?? active ?? items[0])?.id;
  const detail = useQuery({
    queryKey: [...key, id],
    queryFn: async () => (await apiClient.get<PresetInput>(path + "/" + id)).data,
    enabled: Boolean(id),
  });
  const current = draft ?? detail.data;

  const mutation = useMutation({
    mutationFn: async (action: "save" | "delete" | "toggle" | File) => {
      if (typeof action !== "string") {
        if (action.size > 4 * 1024 * 1024) throw new Error(t("tavern.large"));
        const text = await action.text();
        const backup = readBackup(text);
        const hashes =
          !backup && text.includes("<%")
            ? (await apiClient.get<Record<string, string>>(path + "/compatibility/templates")).data
            : {};
        const { input, skipped, ignored, templates } = backup
          ? { input: backup, skipped: 0, ignored: [], templates: 0 }
          : parseTavernPreset(text, action.name, await verifiedTemplates(text, hashes));
        const base = input.name.slice(0, 190);
        let n = 2;
        while (items.some((item) => item.name === input.name)) input.name = base + " (" + n++ + ")";
        const result = await apiClient.post<{ id: string }>(path, input);
        if (templates) toast.info(t("tavern.templates", { count: templates }));
        if (skipped || ignored.length)
          toast.info(t("tavern.skipped", { count: skipped, params: ignored.join(", ") || "—" }));
        toast.success(t("tavern.imported"));
        return result.data.id;
      }
      if (action === "delete") {
        await apiClient.delete(path + "/" + id);
        client.removeQueries({ queryKey: [...key, id] });
        return "";
      }
      if (action === "toggle") {
        await apiClient.put(path + "/active", { active_id: active?.id === id ? null : id });
      } else {
        await apiClient.put(path + "/" + id, draft);
        client.setQueryData([...key, id], draft);
        toast.success(t("settings.saved"));
      }
      return id;
    },
    onSuccess: async (next) => {
      await client.invalidateQueries({ queryKey: key, exact: true });
      await client.invalidateQueries({ queryKey: ["tavern-display"] });
      setSelected(next);
      setEditing(null);
    },
    onError: (error, action) => {
      if (typeof action !== "string" && !(error && "isAxiosError" in error))
        toast.error(t(action.size > 4 * 1024 * 1024 ? "tavern.large" : "tavern.invalid"));
      else showErrorToast(t("settings.saveFailed"), error);
    },
  });

  const disabled = locked || loadingLock || mutation.isPending;
  const busy = disabled || !!draft;
  if (library.isLoading) return <Spinner size={18} />;
  if (library.isError) return <Text color="red">{t("tavern.loadFailed")}</Text>;

  const importButton = (
    <Button
      disabled={busy}
      variant={items.length ? "soft" : "solid"}
      onClick={() => file.current?.click()}
    >
      <FileUp size={15} />
      {t("tavern.import")}
    </Button>
  );

  return (
    <Flex
      direction="column"
      gap="4"
      className="tavern-settings"
    >
      <AgentSettingsLockNotice isLocked={locked} />
      <input
        type="file"
        hidden
        ref={file}
        accept=".json,application/json"
        onChange={(event) => {
          const input = event.currentTarget;
          const chosen = input.files?.[0];
          input.value = "";
          if (chosen) mutation.mutate(chosen);
        }}
      />
      {!items.length ? (
        <Flex
          direction="column"
          align="center"
          gap="3"
          className="tavern-empty"
        >
          <BookMarked
            size={28}
            strokeWidth={1.5}
            color="var(--accent-10)"
          />
          <Text
            size="3"
            weight="medium"
          >
            {t("tavern.empty")}
          </Text>
          <Text
            size="2"
            color="gray"
          >
            {t("tavern.format")}
          </Text>
          {importButton}
        </Flex>
      ) : (
        <>
          <Flex
            align="center"
            justify="between"
            gap="2"
            wrap="wrap"
          >
            <Text
              size="2"
              weight="medium"
            >
              {t("tavern.active")}
            </Text>
            <Badge color={active ? "green" : "gray"}>{active?.name ?? t("tavern.off")}</Badge>
          </Flex>
          <Flex
            align="center"
            gap="2"
            wrap="wrap"
          >
            <Box style={{ flex: "1 1 160px", minWidth: 0 }}>
              <SimpleSelect
                value={id}
                onChange={setSelected}
                options={items.map((item) => ({ value: item.id, label: item.name }))}
                triggerAriaLabel={t("tavern.title")}
                disabled={mutation.isPending || !!draft}
                triggerStyle={{ width: "100%" }}
              />
            </Box>
            {importButton}
            <Button
              variant="soft"
              disabled={!current || busy}
              onClick={() => {
                if (!current) return;
                const file = new Blob([backupPreset(current)], { type: "application/json" });
                const url = URL.createObjectURL(file);
                const a = document.createElement("a");
                a.href = url;
                a.download = current.name + ".openfic.json";
                a.click();
                window.setTimeout(() => URL.revokeObjectURL(url), 5000);
              }}
            >
              <FileDown size={15} />
              {t("tavern.backup")}
            </Button>
            <IconButton
              variant="soft"
              color="red"
              aria-label={t("common.delete")}
              disabled={busy}
              onClick={() => setDeleting(true)}
            >
              <Trash2 size={15} />
            </IconButton>
          </Flex>
          {detail.isError ? (
            <Text color="red">{t("tavern.loadFailed")}</Text>
          ) : current ? (
            <>
              <Flex
                gap="2"
                align="center"
                justify="between"
                className="tavern-actions"
                wrap="wrap"
              >
                <Text
                  size="2"
                  weight="medium"
                >
                  {draft ? t("tavern.unsaved") : t("tavern.details")}
                </Text>
                {draft ? (
                  <Flex gap="2">
                    <Button
                      variant="soft"
                      color="gray"
                      disabled={mutation.isPending}
                      onClick={() => setEditing(null)}
                    >
                      {t("common.cancel")}
                    </Button>
                    <Button
                      disabled={
                        disabled ||
                        !draft.name.trim() ||
                        !draft.preset.prompts.some((p) => p.content.trim())
                      }
                      onClick={() => mutation.mutate("save")}
                    >
                      {t("common.save")}
                    </Button>
                  </Flex>
                ) : (
                  <Button
                    disabled={disabled}
                    variant={active?.id === id ? "soft" : "solid"}
                    onClick={() => mutation.mutate("toggle")}
                  >
                    {t(active?.id === id ? "tavern.disable" : "tavern.enable")}
                  </Button>
                )}
              </Flex>
              <PresetEditor
                key={id}
                value={current}
                disabled={disabled}
                onChange={(value) => setEditing({ id, value })}
              />
            </>
          ) : (
            <Spinner size={18} />
          )}
          <ConfirmDialog
            open={deleting}
            onOpenChange={setDeleting}
            title={t("tavern.remove")}
            description={t("tavern.confirm", { name: current?.name })}
            confirmText={t("common.delete")}
            onConfirm={() => {
              if (!busy) mutation.mutate("delete");
            }}
          />
        </>
      )}
      <Text
        size="1"
        color="gray"
      >
        {t("tavern.scope")}
      </Text>
    </Flex>
  );
}

function PresetEditor({
  value,
  disabled,
  onChange,
}: {
  value: PresetInput;
  disabled: boolean;
  onChange: (next: PresetInput) => void;
}) {
  const { t } = useTranslation();
  const { preset } = value;
  const change = (patch: Partial<PresetInput["preset"]>) =>
    onChange({ ...value, preset: { ...preset, ...patch } });
  function updatePrompt(index: number, patch: Partial<TavernPrompt>) {
    change({ prompts: preset.prompts.map((p, i) => (index === i ? { ...p, ...patch } : p)) });
  }
  function move(index: number, delta: number) {
    const prompts = [...preset.prompts];
    prompts.splice(index + delta, 0, ...prompts.splice(index, 1));
    change({ prompts });
  }
  const [search, setSearch] = useState("");
  const [word, setWord] = useState("");
  const { options: modelOptions } = useLlmModelOptions();
  const books = preset.books ?? [];
  const rules = preset.rules ?? [];
  const templates = preset.prompts.filter((p) => p.template);
  const params = Object.entries(preset.sampling);
  const reading = preset.reading;
  const paceIndex = preset.prompts.findIndex(
    (p) => p.identifier === "ry-pace-length-anti-lazy" && !p.template,
  );
  const pace = preset.prompts[paceIndex];
  const timing = paceSettings(pace?.content ?? "");
  const adjust = (patch: Parameters<typeof changePace>[1]) =>
    updatePrompt(paceIndex, { enabled: true, content: changePace(pace.content, patch) });
  const enabled = preset.prompts.filter((p) => p.enabled && p.content.trim()).length;
  return (
    <>
      <div className="tavern-fields">
        <Text
          as="label"
          size="2"
        >
          {t("tavern.name")}
          <TextField.Root
            value={value.name}
            maxLength={200}
            disabled={disabled}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
          />
        </Text>
        {(["user", "char"] as const).map((field) => (
          <Text
            key={field}
            as="label"
            size="2"
          >
            {t("tavern." + field)} {"{{" + field + "}}"}
            <TextField.Root
              value={preset[field]}
              maxLength={80}
              disabled={disabled}
              onChange={(e) => change({ [field]: e.target.value })}
            />
          </Text>
        ))}
      </div>
      {preset.prompts.some((p) => p.identifier === "ry-chat-bridge") && (
        <Flex
          direction="column"
          gap="2"
          p="3"
          style={{ background: "var(--gray-a2)", borderRadius: 10 }}
        >
          <Flex
            align="center"
            gap="2"
            wrap="wrap"
          >
            <Text
              size="2"
              weight="medium"
            >
              {t("tavern.mainMode")}
            </Text>
            <Button
              size="1"
              variant={!reading ? "solid" : "soft"}
              disabled={disabled}
              onClick={() => change({ reading: undefined })}
            >
              {t("tavern.story")}
            </Button>
            <Button
              size="1"
              variant={reading ? "solid" : "soft"}
              disabled={disabled}
              onClick={() =>
                change({ reading: reading ?? { speakers: ["ming"], instruction: "" } })
              }
            >
              {t("tavern.reading")}
            </Button>
          </Flex>
          {reading ? (
            <>
              <Text
                size="1"
                color="gray"
              >
                {t("tavern.readingHint")}
              </Text>
              <Flex
                gap="2"
                wrap="wrap"
              >
                {(["ming", "ri", "yue", "custom"] as const).map((key) => {
                  const active = reading.speakers.includes(key);
                  return (
                    <Button
                      key={key}
                      aria-pressed={active}
                      disabled={disabled || (active && reading.speakers.length === 1)}
                      size="1"
                      variant={active ? "solid" : "surface"}
                      onClick={() =>
                        change({
                          reading: {
                            ...reading,
                            speakers: active
                              ? reading.speakers.filter((v) => v !== key)
                              : [...reading.speakers, key],
                          },
                        })
                      }
                    >
                      {t("tavern.slot_" + key)}
                    </Button>
                  );
                })}
              </Flex>
              <TextArea
                disabled={disabled}
                value={reading.instruction}
                maxLength={3000}
                placeholder={t("tavern.readingInput")}
                onChange={(e) => change({ reading: { ...reading, instruction: e.target.value } })}
              />
            </>
          ) : (
            timing.target &&
            pace.content.includes("</DIALOGUE_MIX>") &&
            pace.content.includes("</PARA_RHYTHM>") && (
              <>
                <div className="tavern-fields">
                  <Text
                    as="label"
                    size="2"
                  >
                    {t("tavern.target")}
                    <TextField.Root
                      key={timing.target}
                      type="number"
                      min={1}
                      max={99999}
                      defaultValue={timing.target}
                      disabled={disabled}
                      onBlur={(e) => {
                        const v = e.currentTarget.value;
                        if (v !== timing.target && Number(v) >= 1 && /^\d{1,5}$/.test(v))
                          adjust({ target: v });
                        else e.currentTarget.value = timing.target;
                      }}
                    />
                  </Text>
                  <Text
                    as="label"
                    size="2"
                  >
                    {t("tavern.rhythm")}
                    <SimpleSelect
                      value={timing.rhythm}
                      disabled={disabled}
                      triggerAriaLabel={t("tavern.rhythm")}
                      options={Object.keys(rhythms).map((value) => ({
                        value,
                        label: t("tavern.pace_" + value),
                      }))}
                      onChange={(v) => adjust({ rhythm: v as keyof typeof rhythms })}
                    />
                  </Text>
                  <Text
                    as="label"
                    size="2"
                  >
                    {t("tavern.mix")}
                    <SimpleSelect
                      value={timing.mix}
                      disabled={disabled}
                      triggerAriaLabel={t("tavern.mix")}
                      options={Object.keys(mixes).map((value) => ({
                        value,
                        label: t("tavern.pace_" + value),
                      }))}
                      onChange={(v) => adjust({ mix: v as keyof typeof mixes })}
                    />
                  </Text>
                </div>
                <Text
                  size="1"
                  color="gray"
                >
                  {t("tavern.paceHint")}
                </Text>
                <EclipseControls
                  preset={preset}
                  change={change}
                  disabled={disabled}
                />
              </>
            )
          )}
        </Flex>
      )}
      {templates.length > 0 && (
        <Flex
          gap="2"
          align="center"
          asChild
        >
          <label>
            <Switch
              checked={preset.history_window != null}
              disabled={disabled}
              onCheckedChange={(on) => change({ history_window: on ? 5 : undefined })}
            />
            <Text size="2">{t("tavern.window")}</Text>
            {preset.history_window != null && (
              <TextField.Root
                style={{ width: 80 }}
                size="1"
                type="number"
                min={0}
                max={10000}
                disabled={disabled}
                value={preset.history_window}
                onChange={(e) =>
                  change({
                    history_window: Math.min(
                      10000,
                      Math.max(0, Math.trunc(Number(e.target.value))),
                    ),
                  })
                }
              />
            )}
          </label>
        </Flex>
      )}
      <details>
        <summary style={{ cursor: "pointer" }}>
          <Text
            size="2"
            weight="medium"
          >
            {t("tavern.advanced")}
          </Text>
        </summary>
        <Flex
          direction="column"
          gap="3"
          mt="3"
        >
          <Flex
            align="center"
            justify="between"
            gap="3"
            asChild
          >
            <label>
              <Text size="2">{t("tavern.prefix")}</Text>
              <Switch
                checked={!!preset.prefix_cache}
                disabled={disabled}
                onCheckedChange={(prefix_cache) => change({ prefix_cache })}
              />
            </label>
          </Flex>
          {preset.history_window != null && (
            <Flex
              align="center"
              justify="between"
              gap="3"
              asChild
            >
              <label>
                <Text size="2">{t("tavern.recall")}</Text>
                <TextField.Root
                  style={{ width: 74 }}
                  type="number"
                  min={0}
                  max={30}
                  value={preset.recall ?? 0}
                  disabled={disabled}
                  onChange={(e) =>
                    change({
                      recall: Math.max(0, Math.min(30, Math.trunc(Number(e.target.value)))),
                    })
                  }
                />
              </label>
            </Flex>
          )}
          <Text
            as="label"
            size="2"
          >
            {t("tavern.opening")}
            <TextArea
              resize="vertical"
              rows={3}
              maxLength={8000}
              disabled={disabled}
              value={preset.opening ?? ""}
              onChange={(e) => change({ opening: e.target.value })}
            />
          </Text>
          <Flex
            align="center"
            justify="between"
            gap="3"
            asChild
          >
            <label>
              <Text size="2">{t("tavern.continue")}</Text>
              <TextField.Root
                style={{ width: 74 }}
                type="number"
                min={0}
                max={3}
                value={preset.continue_limit ?? 0}
                disabled={disabled}
                onChange={(e) =>
                  change({
                    continue_limit: Math.max(0, Math.min(3, Math.trunc(Number(e.target.value)))),
                  })
                }
              />
            </label>
          </Flex>
          {templates.length > 0 && (
            <>
              <Flex
                align="center"
                justify="between"
                gap="3"
                asChild
              >
                <label>
                  <Text size="2">{t("tavern.separate")}</Text>
                  <Switch
                    checked={!!preset.separate_status}
                    disabled={disabled}
                    onCheckedChange={(separate_status) => change({ separate_status })}
                  />
                </label>
              </Flex>
              {preset.separate_status && (
                <ModelIdSelect
                  models={modelOptions}
                  value={preset.status_model ?? ""}
                  disabled={disabled}
                  onChange={(status_model) => change({ status_model })}
                  emptyOptionLabel={t("tavern.sameModel")}
                  placeholder={t("tavern.sameModel")}
                />
              )}
            </>
          )}
          <Text
            size="1"
            color="amber"
          >
            {t("tavern.cost")}
          </Text>
          <Text size="2">{t("tavern.replace")}</Text>
          {Object.entries(preset.replacements ?? {}).map(([word, value]) => (
            <Flex
              key={word}
              gap="2"
              align="center"
            >
              <Text
                size="2"
                style={{ flex: 1, overflowWrap: "anywhere" }}
              >
                {word}
              </Text>
              <TextField.Root
                disabled={disabled}
                value={value}
                maxLength={240}
                onChange={(e) =>
                  change({ replacements: { ...preset.replacements, [word]: e.target.value } })
                }
              />
              <IconButton
                variant="ghost"
                color="red"
                disabled={disabled}
                aria-label={t("common.delete")}
                onClick={() => {
                  const copy = { ...preset.replacements };
                  delete copy[word];
                  change({ replacements: copy });
                }}
              >
                <Trash2 size={14} />
              </IconButton>
            </Flex>
          ))}
          <Flex gap="2">
            <TextField.Root
              value={word}
              maxLength={120}
              style={{ flex: 1 }}
              onChange={(e) => setWord(e.target.value)}
              disabled={disabled}
            />
            <Button
              disabled={
                disabled ||
                !word.trim() ||
                Object.hasOwn(preset.replacements ?? {}, word.trim()) ||
                Object.keys(preset.replacements ?? {}).length >= 100
              }
              variant="soft"
              onClick={() => {
                change({ replacements: { ...preset.replacements, [word.trim()]: "" } });
                setWord("");
              }}
            >
              {t("tavern.add")}
            </Button>
          </Flex>
        </Flex>
      </details>
      {!!books.length && (
        <Flex
          direction="column"
          gap="2"
        >
          <Text
            size="2"
            weight="medium"
          >
            {t("tavern.books")}
          </Text>
          {books.map((book, index) => {
            const patch = (newBook: typeof book) =>
              change({ books: books.map((b, i) => (i === index ? newBook : b)) });
            return (
              <Flex
                key={index}
                direction="column"
                gap="1"
              >
                <Flex
                  align="center"
                  gap="2"
                  justify="between"
                >
                  <Text size="2">
                    {book.name} · {book.entries.length}
                  </Text>
                  <Switch
                    aria-label={book.name}
                    disabled={disabled}
                    checked={book.enabled}
                    onCheckedChange={(enabled) => patch({ ...book, enabled })}
                  />
                </Flex>
                <details>
                  <summary style={{ cursor: "pointer" }}>
                    <Text
                      size="1"
                      color="gray"
                    >
                      {t("tavern.editPools")}
                    </Text>
                  </summary>
                  {book.entries.map((entry, i) => {
                    const update = (changes: Partial<typeof entry>) =>
                      patch({
                        ...book,
                        entries: book.entries.map((e, j) =>
                          j === i ? { ...entry, ...changes } : e,
                        ),
                      });
                    return (
                      <details
                        className="tavern-entry"
                        key={i}
                      >
                        <summary>
                          <Text size="2">{entry.name}</Text>
                        </summary>
                        <Flex
                          gap="2"
                          direction="column"
                        >
                          <Switch
                            aria-label={entry.name}
                            checked={entry.enabled}
                            disabled={disabled}
                            onCheckedChange={(enabled) => update({ enabled })}
                          />
                          <Text
                            size="1"
                            color="gray"
                          >
                            {entry.keys.join(" · ")}
                          </Text>
                          <TextArea
                            value={entry.lines.join("\n")}
                            disabled={disabled}
                            rows={6}
                            resize="vertical"
                            onChange={(e) => update({ lines: e.target.value.split("\n") })}
                          />
                        </Flex>
                      </details>
                    );
                  })}
                </details>
              </Flex>
            );
          })}
        </Flex>
      )}
      {templates.length > 0 && (
        <Text
          size="2"
          color="gray"
        >
          {t("tavern.verified", { count: templates.length })}
        </Text>
      )}
      {rules.length > 0 && (
        <details>
          <summary>
            <Text
              size="2"
              weight="medium"
            >
              {t("tavern.regex")} · {rules.filter((r) => r.enabled).length} / {rules.length}
            </Text>
          </summary>
          <Flex
            direction="column"
            gap="2"
            mt="2"
          >
            {rules.map((r, i) => (
              <Flex
                key={i}
                asChild
                align="center"
                gap="2"
              >
                <label>
                  <Switch
                    size="1"
                    aria-label={r.name}
                    checked={r.enabled}
                    disabled={disabled}
                    onCheckedChange={(enabled) =>
                      change({
                        rules: rules.map((row, j) => (i === j ? { ...row, enabled } : row)),
                      })
                    }
                  />
                  <Badge color={r.target === "history" ? "amber" : "gray"}>
                    {t("tavern." + r.target + "Rule")}
                  </Badge>
                  <Text
                    size="2"
                    style={{ overflowWrap: "anywhere" }}
                  >
                    {r.name}
                  </Text>
                </label>
              </Flex>
            ))}
          </Flex>
        </details>
      )}
      {params.length > 0 && (
        <Flex
          direction="column"
          gap="2"
        >
          <Flex
            align="center"
            justify="between"
            gap="3"
            asChild
          >
            <label>
              <Text
                size="2"
                weight="medium"
              >
                {t("tavern.sampling")}
              </Text>
              <Switch
                checked={preset.use_sampling}
                disabled={disabled}
                onCheckedChange={(v) => change({ use_sampling: v })}
              />
            </label>
          </Flex>
          <Flex
            gap="1"
            wrap="wrap"
          >
            {params.map(([name, number]) => (
              <Badge
                key={name}
                color={preset.use_sampling ? undefined : "gray"}
              >
                {name} {number}
              </Badge>
            ))}
          </Flex>
        </Flex>
      )}
      <Flex
        direction="column"
        gap="1"
      >
        <Flex
          align="center"
          justify="between"
          gap="2"
          mb="1"
        >
          <Text
            size="2"
            weight="medium"
          >
            {t("tavern.prompts")}
          </Text>
          <Text
            size="1"
            color="gray"
          >
            {enabled} / {preset.prompts.length - 1}
          </Text>
        </Flex>
        {preset.prompts.length > 12 && (
          <TextField.Root
            placeholder={t("tavern.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        )}
        {preset.prompts.map((p, i) =>
          search && !p.name.toLowerCase().includes(search.toLowerCase()) ? null : p.identifier ===
            "chatHistory" ? (
            <Text
              key={p.identifier}
              className="tavern-history"
              size="1"
              color="gray"
            >
              {t("tavern.history")}
            </Text>
          ) : (
            <div
              key={p.identifier}
              className="tavern-entry"
            >
              <details>
                <summary>
                  <Text
                    size="2"
                    color={p.enabled ? undefined : "gray"}
                  >
                    {p.name}
                  </Text>{" "}
                  {p.template && <Badge>EJS</Badge>} <Badge color="gray">{p.role}</Badge>{" "}
                  {p.depth != null && <Badge>{t("tavern.depth", { depth: p.depth })}</Badge>}
                </summary>
                <Flex
                  align="center"
                  gap="2"
                  wrap="wrap"
                  mb="2"
                >
                  <SimpleSelect
                    size="1"
                    triggerAriaLabel={t("tavern.role")}
                    disabled={disabled}
                    options={["system", "user", "assistant"].map((role) => ({
                      value: role,
                      label: role,
                    }))}
                    value={p.role}
                    onChange={(role) => updatePrompt(i, { role: role as TavernPrompt["role"] })}
                  />
                  {p.depth == null ? (
                    <>
                      <IconButton
                        size="1"
                        variant="soft"
                        aria-label={t("tavern.up")}
                        disabled={disabled || i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp size={14} />
                      </IconButton>
                      <IconButton
                        size="1"
                        variant="soft"
                        aria-label={t("tavern.down")}
                        disabled={disabled || i === preset.prompts.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown size={14} />
                      </IconButton>
                    </>
                  ) : (
                    <Text
                      size="1"
                      color="gray"
                    >
                      {t("tavern.fixedDepth", { order: p.order })}
                    </Text>
                  )}
                </Flex>
                <TextArea
                  resize="vertical"
                  rows={5}
                  value={p.content}
                  readOnly={p.template}
                  aria-label={p.name}
                  disabled={disabled}
                  onChange={(e) => updatePrompt(i, { content: e.target.value })}
                />
              </details>
              <Switch
                aria-label={p.name}
                checked={p.enabled}
                disabled={disabled}
                onCheckedChange={(v) => updatePrompt(i, { enabled: v })}
              />
            </div>
          ),
        )}
      </Flex>
    </>
  );
}
