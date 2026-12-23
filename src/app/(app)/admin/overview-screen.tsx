"use client";

import { useState } from "react";
import { Card, CardHeader, ErrorState, Loading, PageHeader, SelectInput, Stat, Table, Td } from "@/components/ui";
import { useApi } from "@/lib/client/api";
import { adminError, daysAgo, fmt } from "./admin-shell";

type Totals = { tokens: number; inputTokens: number; outputTokens: number; answers: number; costUsd: number };
type Analytics = {
  users: { total: number; newInWindow: number; activeInWindow: number; byRole: Record<string, number> };
  firms: { total: number };
  features: {
    questionsByInputType: Record<string, number>;
    conversationsStarted: number;
    uploads: number;
    feedback: { up: number; down: number };
    paidPurchases: number;
  };
  tokens: Totals;
  topUsers: ({ userId: string; name: string | null; email: string | null; role: string | null } & Totals)[];
  truncated: boolean;
};

export function WindowPicker({ days, onChange }: { days: number; onChange: (d: number) => void }) {
  return (
    <SelectInput label="Period" value={String(days)} onChange={(e) => onChange(Number(e.target.value))} className="w-44">
      <option value="7">Last 7 days</option>
      <option value="30">Last 30 days</option>
      <option value="90">Last 90 days</option>
      <option value="365">Last 12 months</option>
    </SelectInput>
  );
}

export function OverviewScreen() {
  const [days, setDays] = useState(30);
  const data = useApi<Analytics>(`/api/admin/analytics?from=${daysAgo(days)}`);
  const a = data.data;

  return (
    <>
      <PageHeader title="Overview" action={<WindowPicker days={days} onChange={setDays} />}>
        Who uses InTax and which features they use.
      </PageHeader>
      {data.loading && !a ? (
        <Loading label="Loading…" />
      ) : !a ? (
        <ErrorState message={data.error ? adminError(data.error) : "Couldn't load analytics."} onRetry={data.reload} />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Users" value={fmt.n(a.users.total)} hint={`${fmt.n(a.users.newInWindow)} new in this period`} />
            <Stat label="Active users" value={fmt.n(a.users.activeInWindow)} hint="Got at least one answer" />
            <Stat label="Answers" value={fmt.n(a.tokens.answers)} hint={`${fmt.n(a.features.conversationsStarted)} chats started`} />
            <Stat label="Tokens used" value={fmt.n(a.tokens.tokens)} hint={`Model cost ${fmt.usd(a.tokens.costUsd)}`} />
            <Stat label="Firms" value={fmt.n(a.firms.total)} />
            <Stat label="Files uploaded" value={fmt.n(a.features.uploads)} />
            <Stat
              label="Feedback"
              value={`${fmt.n(a.features.feedback.up)} up · ${fmt.n(a.features.feedback.down)} down`}
            />
            <Stat label="Paid purchases" value={fmt.n(a.features.paidPurchases)} />
          </div>
          {a.truncated ? (
            <p className="text-sm text-amber-800 dark:text-amber-300">
              Token totals cover the first rows only; the period has more usage than one read takes.
            </p>
          ) : null}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Users by plan" />
              <Breakdown values={a.users.byRole} />
            </Card>
            <Card>
              <CardHeader title="Questions by input" />
              <Breakdown values={a.features.questionsByInputType} />
            </Card>
          </div>
          <Card>
            <CardHeader title="Top users by tokens" />
            {a.topUsers.length === 0 ? (
              <p className="px-5 py-6 text-sm text-zinc-500">No usage in this period.</p>
            ) : (
              <Table head={["User", "Plan", "Answers", "Tokens", "Cost"]}>
                {a.topUsers.map((u) => (
                  <tr key={u.userId}>
                    <Td>
                      <div className="font-medium">{u.name ?? "—"}</div>
                      <div className="text-xs text-zinc-500">{u.email}</div>
                    </Td>
                    <Td>{u.role ?? "—"}</Td>
                    <Td className="tabular-nums">{fmt.n(u.answers)}</Td>
                    <Td className="tabular-nums">{fmt.n(u.tokens)}</Td>
                    <Td className="tabular-nums">{fmt.usd(u.costUsd)}</Td>
                  </tr>
                ))}
              </Table>
            )}
          </Card>
        </div>
      )}
    </>
  );
}

function Breakdown({ values }: { values: Record<string, number> }) {
  const entries = Object.entries(values);
  const max = Math.max(1, ...entries.map(([, v]) => v));
  return (
    <ul className="flex flex-col gap-3 p-5">
      {entries.map(([k, v]) => (
        <li key={k} className="text-sm">
          <div className="flex justify-between">
            <span className="capitalize">{k}</span>
            <span className="tabular-nums">{fmt.n(v)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-zinc-100 dark:bg-zinc-800">
            <div className="h-2 rounded-full bg-emerald-600" style={{ width: `${(v / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
