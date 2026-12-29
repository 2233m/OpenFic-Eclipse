// Modified for OpenFic Eclipse, 2026 (derived from syrizelink/OpenFic under Apache-2.0).
import { Box, Button, Dialog, Flex, Switch, Text, TextField } from "@radix-ui/themes";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";

import { SimpleSelect } from "@/components/select";
import { showErrorToast } from "@/components/toast";
import { apiClient, updateWorldInfoEntry } from "@/lib/api-client";
import type { WorldBook, WorldInfoEntryBrief } from "@/lib/world-info.types";

export function BookSelector({
  books,
  id,
  onChange,
  worldId,
  count,
}: {
  books: WorldBook[];
  id: string;
  onChange: (id: string) => void;
  worldId: string;
  count: number;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const book = books.find((b) => b.id === id);
  const toggle = useMutation({
    mutationFn: (enabled: boolean) =>
      apiClient.put(`/world-info/${worldId}/books/${id}`, { enabled }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["world-info-entries", worldId] }),
    onError: (error) => showErrorToast(t("settings.saveFailed"), error),
  });
  return (
    <Flex
      direction="column"
      gap="1"
    >
      <SimpleSelect
        triggerStyle={{ width: "100%" }}
        triggerAriaLabel={t("worldInfo.book")}
        value={id || "ungrouped"}
        onChange={(value) => onChange(value === "ungrouped" ? "" : value)}
        options={[
          { value: "ungrouped", label: t("worldInfo.ungrouped") },
          ...books.map((b) => ({
            value: b.id,
            label: b.name,
            description: t(b.enabled ? "worldInfo.bookOn" : "worldInfo.bookOff"),
          })),
        ]}
      />
      <Flex
        align="center"
        justify="between"
        gap="1"
      >
        <Text
          size="1"
          color="gray"
        >
          {t("worldInfo.entryCountLabel", { count })}
        </Text>
        {book && (
          <Text
            as="label"
            size="1"
          >
            <Flex
              align="center"
              gap="2"
            >
              {t(book.enabled ? "worldInfo.bookOn" : "worldInfo.bookOff")}
              <Switch
                size="1"
                aria-label={t("worldInfo.bookToggle")}
                disabled={toggle.isPending}
                checked={book.enabled}
                onCheckedChange={toggle.mutate}
              />
            </Flex>
          </Text>
        )}
      </Flex>
      {book && (
        <Text
          size="1"
          color="gray"
        >
          {t("worldInfo.ruleHint")}
        </Text>
      )}
    </Flex>
  );
}

export function ActivationEditor({
  entry,
  close,
}: {
  entry: WorldInfoEntryBrief;
  close: () => void;
}) {
  const { t } = useTranslation();
  const client = useQueryClient();
  const initial = entry.activation!;
  const [rule, setRule] = useState(initial);
  const [keys, setKeys] = useState(initial.keys.join(", "));
  const [secondary, setSecondary] = useState(initial.secondary.join(", "));
  const split = (text: string) =>
    text
      .split(/[,，\n]/)
      .map((k) => k.trim())
      .filter(Boolean);
  const save = useMutation({
    mutationFn: () =>
      updateWorldInfoEntry(entry.id, {
        activation: { ...rule, keys: split(keys), secondary: split(secondary) },
      }),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["world-info-entries", entry.worldInfoId] }),
        client.invalidateQueries({ queryKey: ["world-info-entry-detail", entry.id] }),
      ]);
      close();
    },
    onError: (error) => showErrorToast(t("settings.saveFailed"), error),
  });
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <Dialog.Content maxWidth="460px">
        <Dialog.Title>{t("worldInfo.activation")}</Dialog.Title>
        <Dialog.Description
          color="gray"
          size="2"
        >
          {entry.name}
        </Dialog.Description>
        <Flex
          direction="column"
          gap="3"
          mt="4"
        >
          <Flex
            justify="between"
            align="center"
          >
            <Text size="2">{t("worldInfo.constant")}</Text>
            <Switch
              aria-label={t("worldInfo.constant")}
              checked={rule.constant}
              onCheckedChange={(constant) => setRule({ ...rule, constant })}
            />
          </Flex>
          {!rule.constant && (
            <>
              <Text
                as="label"
                size="2"
              >
                {t("worldInfo.keys")}
                <TextField.Root
                  value={keys}
                  onChange={(e) => setKeys(e.target.value)}
                />
              </Text>
              <Text
                as="label"
                size="2"
              >
                {t("worldInfo.secondary")}
                <TextField.Root
                  value={secondary}
                  onChange={(e) => setSecondary(e.target.value)}
                />
              </Text>
              {secondary && (
                <SimpleSelect
                  value={String(rule.logic)}
                  onChange={(v) => setRule({ ...rule, logic: Number(v) })}
                  options={["AND ANY", "NOT ALL", "NOT ANY", "AND ALL"].map((label, i) => ({
                    value: String(i),
                    label,
                  }))}
                />
              )}
            </>
          )}
          <Text size="2">{t("worldInfo.position")}</Text>
          <SimpleSelect
            value={String(rule.position)}
            onChange={(v) => setRule({ ...rule, position: Number(v) })}
            options={[0, 1, 2, 3, 4, 5, 6, 7].map((n) => ({
              value: String(n),
              label: t("worldInfo.positions." + n),
            }))}
          />
          <Flex
            gap="3"
            wrap="wrap"
          >
            {(["order", "depth", "scan", "probability"] as const).map(
              (key) =>
                (key !== "depth" || rule.position === 4) &&
                (key !== "scan" || !rule.constant) && (
                  <Box
                    key={key}
                    style={{ flex: "1 1 100px" }}
                  >
                    <Text
                      as="label"
                      size="2"
                    >
                      {t("worldInfo.rule." + key)}
                      <TextField.Root
                        type="number"
                        min={0}
                        value={String(rule[key])}
                        onChange={(e) =>
                          setRule({
                            ...rule,
                            [key]: Math.max(0, Math.trunc(Number(e.target.value))),
                          })
                        }
                      />
                    </Text>
                  </Box>
                ),
            )}
          </Flex>
          {rule.position === 7 && (
            <Text
              as="label"
              size="2"
            >
              {t("worldInfo.outlet")}
              <TextField.Root
                value={rule.outlet}
                onChange={(e) => setRule({ ...rule, outlet: e.target.value })}
              />
            </Text>
          )}
          {rule.position === 4 && (
            <SimpleSelect
              value={String(rule.role)}
              onChange={(val) => setRule({ ...rule, role: Number(val) })}
              options={["system", "user", "assistant"].map((label, i) => ({
                label,
                value: String(i),
              }))}
            />
          )}
          <details>
            <summary style={{ cursor: "pointer", fontSize: 14 }}>
              {t("worldInfo.moreRules")}
            </summary>
            <Flex
              direction="column"
              gap="2"
              mt="2"
            >
              <Text
                as="label"
                size="2"
              >
                {t("worldInfo.group")}
                <TextField.Root
                  value={rule.group}
                  onChange={(e) => setRule({ ...rule, group: e.target.value })}
                />
              </Text>
              <Flex
                gap="2"
                wrap="wrap"
              >
                {(["group_weight", "delay", "sticky", "cooldown"] as const).map((k) => (
                  <Text
                    as="label"
                    size="2"
                    key={k}
                    style={{ flex: "1 1 130px" }}
                  >
                    {t("worldInfo." + k)}
                    <TextField.Root
                      type="number"
                      min={0}
                      max={100000}
                      value={rule[k]}
                      onChange={(e) =>
                        setRule({
                          ...rule,
                          [k]: Math.min(100000, Math.max(0, Math.trunc(Number(e.target.value)))),
                        })
                      }
                    />
                  </Text>
                ))}
              </Flex>
              {(
                [
                  "group_override",
                  "whole_words",
                  "case_sensitive",
                  "exclude_recursion",
                  "prevent_recursion",
                ] as const
              ).map((k) => (
                <Flex
                  key={k}
                  align="center"
                  gap="2"
                  asChild
                >
                  <label>
                    <Switch
                      size="1"
                      checked={rule[k]}
                      onCheckedChange={(v) => setRule({ ...rule, [k]: v })}
                    />
                    <Text size="2">{t("worldInfo." + k)}</Text>
                  </label>
                </Flex>
              ))}
            </Flex>
          </details>
          <Flex
            gap="2"
            justify="end"
          >
            <Button
              variant="soft"
              color="gray"
              onClick={close}
            >
              {t("common.cancel")}
            </Button>
            <Button
              loading={save.isPending}
              disabled={
                (rule.position === 7 && !rule.outlet.trim()) ||
                rule.scan > 1000 ||
                rule.depth > 10000 ||
                rule.probability > 100
              }
              onClick={() => save.mutate()}
            >
              {t("common.save")}
            </Button>
          </Flex>
        </Flex>
      </Dialog.Content>
    </Dialog.Root>
  );
}
