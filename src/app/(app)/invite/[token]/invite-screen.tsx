"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/components/app/app-context";
import { PageBody } from "@/components/app/app-shell";
import { Alert, Button, Card, PageHeader } from "@/components/ui";
import { api } from "@/lib/client/api";

type Accepted = { firm: { id: string; name: string } | null; allocatedTokens: number; note: string | null };

export function InviteScreen() {
  const { t, errorText, refreshMe, formatNumber } = useApp();
  const params = useParams<{ token: string }>();
  const token = typeof params.token === "string" ? decodeURIComponent(params.token) : "";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<Accepted | null>(null);

  return (
    <PageBody>
      <PageHeader title={t("invite.title")} />
      <Card className="max-w-lg">
        <div className="flex flex-col gap-4 p-5">
          {done ? (
            <>
              <Alert tone="success">
                {t("invite.done", { firm: done.firm?.name ?? "" })}
                {done.allocatedTokens > 0 ? ` ${t("invite.tokensAdded", { n: formatNumber(done.allocatedTokens) })}` : ""}
              </Alert>
              {done.note ? <Alert tone="info">{done.note}</Alert> : null}
              <Link
                href="/dashboard"
                className="inline-flex h-10 items-center justify-center rounded-lg bg-emerald-700 px-4 text-sm font-medium text-white hover:bg-emerald-800"
              >
                {t("invite.start")}
              </Link>
            </>
          ) : (
            <>
              <p className="text-zinc-700 dark:text-zinc-300">{t("invite.intro")}</p>
              {error ? <Alert>{error}</Alert> : null}
              <Button
                variant="primary"
                busy={busy}
                disabled={!token}
                onClick={async () => {
                  setBusy(true);
                  setError(null);
                  try {
                    const res = await api<Accepted>("/api/invitations/accept", { method: "POST", json: { token } });
                    setDone(res);
                    refreshMe();
                  } catch (err) {
                    setError(errorText(err));
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t("invite.accept")}
              </Button>
            </>
          )}
        </div>
      </Card>
    </PageBody>
  );
}
