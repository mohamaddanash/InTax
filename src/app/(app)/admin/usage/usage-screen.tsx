"use client";

import { useState } from "react";
import { Card, Empty, ErrorState, Loading, PageHeader, SelectInput, Stat, Table, Td } from "@/components/ui";
import { useApi } from "@/lib/client/api";
import { adminError, daysAgo, fmt } from "../admin-shell";
import { WindowPicker } from "../overview-screen";

type Totals = { tokens: number; inputTokens: number; outputTokens: number; answers: number; costUsd: number };
type Usage = { from: string; to: string; groupBy: string; totals: Totals; items: ({ key: string; label: string } & Totals)[]; truncated: boolean };

const GROUPS = { user: "User", firm: "Firm", day: "Day", model: "Model" } as const;

export function UsageScreen() {
  const [days, setDays] = useState(30);
  const [groupBy, setGroupBy] = useState<keyof typeof GROUPS>("user");
  const data = useApi<Usage>(`/api/admin/usage?groupBy=${groupBy}&from=${daysAgo(days)}`);
  const u = data.data;

  return (
    <>
      <PageHeader
        title="Usage"
        action={
          <div className="flex flex-wrap gap-3">
            <SelectInput
              label="Group by"
              value={groupBy}
              onChange={(e) => setGroupBy(e.target.value as keyof typeof GROUPS)}
              className="w-36"
            >
              {Object.entries(GROUPS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </SelectInput>
            <WindowPicker days={days} onChange={setDays} />
          </div>
        }
      >
        Tokens spent on answers. Firm rows leave out people who aren&apos;t in a firm.
      </PageHeader>
      {data.loading && !u ? (
        <Loading label="Loading…" />
      ) : !u ? (
        <ErrorState message={data.error ? adminError(data.error) : "Couldn't load usage."} onRetry={data.reload} />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-3 sm:grid-cols-4">
            <Stat label="Answers" value={fmt.n(u.totals.answers)} />
            <Stat label="Tokens" value={fmt.n(u.totals.tokens)} />
            <Stat label="In / out" value={`${fmt.n(u.totals.inputTokens)} / ${fmt.n(u.totals.outputTokens)}`} />
            <Stat label="Model cost" value={fmt.usd(u.totals.costUsd)} />
          </div>
          {u.truncated ? (
            <p className="text-sm text-amber-800 dark:text-amber-300">This period has more rows than one read takes, so totals are partial.</p>
          ) : null}
          <Card>
            {u.items.length === 0 ? (
              <Empty>No usage in this period.</Empty>
            ) : (
              <Table head={[GROUPS[groupBy], "Answers", "Input", "Output", "Tokens", "Cost"]}>
                {u.items.map((row) => (
                  <tr key={row.key}>
                    <Td className="max-w-xs truncate">{row.key === "null" || !row.key ? "Not in a firm" : row.label}</Td>
                    <Td className="tabular-nums">{fmt.n(row.answers)}</Td>
                    <Td className="tabular-nums">{fmt.n(row.inputTokens)}</Td>
                    <Td className="tabular-nums">{fmt.n(row.outputTokens)}</Td>
                    <Td className="tabular-nums font-medium">{fmt.n(row.tokens)}</Td>
                    <Td className="tabular-nums">{fmt.usd(row.costUsd)}</Td>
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
