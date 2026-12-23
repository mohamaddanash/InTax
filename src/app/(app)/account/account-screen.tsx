"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useApp } from "@/components/app/app-context";
import { PageBody } from "@/components/app/app-shell";
import { Alert, Button, Card, PageHeader, SelectInput, TextInput } from "@/components/ui";
import { api } from "@/lib/client/api";
import { dynamicKey, isUiLocale, LANGUAGE_NAMES, UI_LOCALES } from "@/lib/i18n/messages";

export function AccountScreen() {
  const { me, t, setLocale, refreshMe, errorText } = useApp();
  const { profile } = me;
  const [name, setName] = useState(profile.name);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const roleKey = dynamicKey("role", profile.role);
  const staffKey = dynamicKey("staffRole", me.staffRole);

  async function saveName() {
    const trimmed = name.trim();
    if (!trimmed || trimmed === profile.name) return;
    setSaving(true);
    setMessage(null);
    try {
      await api("/api/me", { method: "PATCH", json: { name: trimmed } });
      refreshMe();
      setMessage({ tone: "success", text: t("app.saved") });
    } catch (err) {
      setMessage({ tone: "error", text: errorText(err) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <PageBody>
      <PageHeader title={t("account.title")} />
      <Card className="max-w-2xl">
        <div className="flex flex-col gap-5 p-5">
          {message ? <Alert tone={message.tone}>{message.text}</Alert> : null}
          <form
            className="flex flex-wrap items-end gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void saveName();
            }}
          >
            <TextInput
              label={t("account.name")}
              value={name}
              maxLength={120}
              onChange={(e) => setName(e.target.value)}
              className="min-w-0 flex-1"
            />
            <Button type="submit" variant="primary" busy={saving} disabled={!name.trim() || name.trim() === profile.name}>
              {saving ? t("app.saving") : t("app.save")}
            </Button>
          </form>
          <SelectInput
            label={t("account.language")}
            value={isUiLocale(profile.locale) ? profile.locale : "en"}
            onChange={async (e) => {
              const next = e.target.value;
              if (!isUiLocale(next)) return;
              setMessage(null);
              try {
                await setLocale(next);
                setMessage({ tone: "success", text: t("app.saved") });
              } catch (err) {
                setMessage({ tone: "error", text: errorText(err) });
              }
            }}
          >
            {UI_LOCALES.map((l) => (
              <option key={l} value={l}>
                {LANGUAGE_NAMES[l]}
              </option>
            ))}
          </SelectInput>
        </div>
        <dl className="divide-y divide-zinc-200 border-t border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
          <Row label={t("account.email")} value={<span dir="ltr">{profile.email}</span>} />
          <Row label={t("account.plan")} value={roleKey ? t(roleKey) : profile.role} />
          {me.firm ? <Row label={t("account.firm")} value={me.firm.name} /> : null}
          {me.staffRole ? <Row label={t("account.staffRole")} value={staffKey ? t(staffKey) : me.staffRole} /> : null}
        </dl>
      </Card>
      <p className="mt-6 text-sm">
        <Link href="/reset-password" className="font-medium text-emerald-700 hover:underline dark:text-emerald-400">
          {t("account.changePassword")}
        </Link>
      </p>
    </PageBody>
  );
}

function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 px-5 py-4 sm:flex-row sm:justify-between">
      <dt className="text-sm text-zinc-500">{label}</dt>
      <dd className="text-sm font-medium">{value}</dd>
    </div>
  );
}
