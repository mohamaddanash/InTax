"use client";

import Link from "next/link";
import { useState } from "react";
import { useApp } from "@/components/app/app-context";
import { PageBody } from "@/components/app/app-shell";
import { Alert, Badge, Button, Card, CardHeader, Empty, ErrorState, Loading, PageHeader, Stat, Table, Td } from "@/components/ui";
import { api, useApi } from "@/lib/client/api";
import { dynamicKey, intlLocale } from "@/lib/i18n/messages";

type Pkg = { id: string; name: string; audience: string; price: number; currency: string; tokens: number; max_seats: number | null };
type Purchase = {
  id: string;
  firm_id: string | null;
  amount_paid: number;
  currency: string;
  tokens_granted: number;
  status: string;
  created_at: string;
  paid_at: string | null;
  packages: { name: string } | null;
};
type LedgerRow = { id: string; delta: number; reason: string; note: string | null; created_at: string };

const AUDIENCE_ORDER = ["student", "user", "accountant", "firm"];

export function TokensScreen() {
  const { me, t, errorText, formatNumber, formatDate, refreshMe, locale } = useApp();
  const packages = useApi<{ items: Pkg[] }>("/api/packages");
  const purchases = useApi<{ items: Purchase[] }>("/api/purchases?limit=50");
  const ledger = useApi<{ balance: number; items: LedgerRow[] }>("/api/tokens?limit=50");
  const [requesting, setRequesting] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  const money = (amount: number, currency: string) => {
    try {
      return new Intl.NumberFormat(intlLocale(locale), {
        style: "currency",
        currency,
        maximumFractionDigits: 2,
      }).format(amount);
    } catch {
      return `${formatNumber(amount)} ${currency}`;
    }
  };

  async function request(pkg: Pkg) {
    setRequesting(pkg.id);
    setNotice(null);
    try {
      await api("/api/purchases", { method: "POST", json: { packageId: pkg.id } });
      setNotice({ tone: "success", text: t("tokens.requested") });
      purchases.reload();
      refreshMe();
    } catch (err) {
      setNotice({ tone: "error", text: errorText(err) });
    } finally {
      setRequesting(null);
    }
  }

  const isOwner = Boolean(me.firm?.isOwner);
  const grouped = AUDIENCE_ORDER.map((a) => ({ audience: a, items: (packages.data?.items ?? []).filter((p) => p.audience === a) })).filter(
    (g) => g.items.length > 0,
  );

  return (
    <PageBody>
      <PageHeader title={t("tokens.title")} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t("tokens.balance")} value={formatNumber(me.tokens.balance)} />
        <Stat label={t("tokens.usedThisMonth")} value={formatNumber(me.tokens.usedThisMonth)} />
        <Stat
          label={t("tokens.monthlyLimit")}
          value={me.tokens.monthlyLimit === null ? t("tokens.noLimit") : formatNumber(me.tokens.monthlyLimit)}
        />
      </div>
      {me.tokens.freeUsage ? (
        <div className="mt-4">
          <Alert tone="info">{t("tokens.testerNote")}</Alert>
        </div>
      ) : null}

      <Card className="mt-8">
        <CardHeader title={t("tokens.packages")}>{t("tokens.packagesIntro")}</CardHeader>
        {notice ? (
          <div className="px-5 pt-4">
            <Alert tone={notice.tone}>{notice.text}</Alert>
          </div>
        ) : null}
        {packages.loading && !packages.data ? (
          <Loading label={t("app.loading")} />
        ) : packages.error && !packages.data ? (
          <ErrorState message={errorText(packages.error)} onRetry={packages.reload} retryLabel={t("app.retry")} />
        ) : grouped.length === 0 ? (
          <Empty>{t("tokens.noPackages")}</Empty>
        ) : (
          <div className="flex flex-col gap-6 p-5">
            {grouped.map((g) => {
              const audienceKey = dynamicKey("tokens.audience", g.audience);
              const firmBlocked = g.audience === "firm" && !isOwner;
              return (
                <div key={g.audience}>
                  <h3 className="mb-2 text-sm font-medium text-zinc-500">{audienceKey ? t(audienceKey) : g.audience}</h3>
                  {firmBlocked ? (
                    <p className="mb-2 text-sm text-zinc-600 dark:text-zinc-400">
                      {me.firm ? (
                        t("tokens.ownerOnly")
                      ) : (
                        <Link href="/firm" className="text-emerald-700 hover:underline dark:text-emerald-400">
                          {t("tokens.needFirm")}
                        </Link>
                      )}
                    </p>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {g.items.map((p) => (
                      <div key={p.id} className="flex flex-col gap-2 rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
                        <div className="font-medium" dir="auto">
                          {p.name}
                        </div>
                        <div className="text-2xl font-semibold tabular-nums">{money(p.price, p.currency)}</div>
                        <div className="text-sm text-zinc-600 dark:text-zinc-400">
                          {t("app.tokens", { n: formatNumber(p.tokens) })}
                          {p.max_seats ? ` · ${t("tokens.seats", { n: formatNumber(p.max_seats) })}` : ""}
                        </div>
                        <Button
                          className="mt-auto"
                          variant="primary"
                          disabled={firmBlocked || requesting !== null}
                          busy={requesting === p.id}
                          onClick={() => void request(p)}
                        >
                          {t("tokens.request")}
                        </Button>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card className="mt-8">
        <CardHeader title={t("tokens.purchases")} />
        {purchases.loading && !purchases.data ? (
          <Loading label={t("app.loading")} />
        ) : purchases.error && !purchases.data ? (
          <ErrorState message={errorText(purchases.error)} onRetry={purchases.reload} retryLabel={t("app.retry")} />
        ) : !purchases.data?.items.length ? (
          <Empty>{t("tokens.noPurchases")}</Empty>
        ) : (
          <Table head={[t("tokens.date"), t("tokens.package"), t("nav.tokens"), t("tokens.amount"), t("tokens.status")]}>
            {purchases.data.items.map((p) => {
              const statusKey = dynamicKey("tokens.status", p.status);
              return (
                <tr key={p.id}>
                  <Td>{formatDate(p.created_at)}</Td>
                  <Td>
                    <span dir="auto">{p.packages?.name ?? "—"}</span>
                    {p.firm_id ? <span className="ms-2 text-xs text-zinc-500">{t("tokens.forFirm")}</span> : null}
                  </Td>
                  <Td className="tabular-nums">{formatNumber(p.tokens_granted)}</Td>
                  <Td className="tabular-nums">{money(p.amount_paid, p.currency)}</Td>
                  <Td>
                    <Badge tone={p.status === "paid" ? "good" : p.status === "pending" ? "warn" : "neutral"}>
                      {statusKey ? t(statusKey) : p.status}
                    </Badge>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>

      <Card className="mt-8">
        <CardHeader title={t("tokens.history")} />
        {ledger.loading && !ledger.data ? (
          <Loading label={t("app.loading")} />
        ) : ledger.error && !ledger.data ? (
          <ErrorState message={errorText(ledger.error)} onRetry={ledger.reload} retryLabel={t("app.retry")} />
        ) : !ledger.data?.items.length ? (
          <Empty>{t("tokens.noHistory")}</Empty>
        ) : (
          <Table head={[t("tokens.date"), t("tokens.what"), t("tokens.change")]}>
            {ledger.data.items.map((row) => {
              const reasonKey = dynamicKey("tokens.reason", row.reason);
              return (
                <tr key={row.id}>
                  <Td>{formatDate(row.created_at, true)}</Td>
                  <Td>
                    {reasonKey ? t(reasonKey) : row.reason}
                    {row.note ? (
                      <span className="block text-xs text-zinc-500" dir="auto">
                        {row.note}
                      </span>
                    ) : null}
                  </Td>
                  <Td
                    className={`tabular-nums ${row.delta >= 0 ? "text-emerald-700 dark:text-emerald-400" : "text-zinc-700 dark:text-zinc-300"}`}
                  >
                    <span dir="ltr">
                      {row.delta > 0 ? "+" : ""}
                      {formatNumber(row.delta)}
                    </span>
                  </Td>
                </tr>
              );
            })}
          </Table>
        )}
      </Card>
    </PageBody>
  );
}
