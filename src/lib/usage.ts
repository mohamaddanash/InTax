import type { AdminClient } from "@/lib/supabase/admin";
import { dbError } from "@/lib/api/http";

export type UsageRow = {
  user_id: string;
  firm_id: string | null;
  model: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number | null;
  created_at: string;
};

const PAGE = 1000;

/**
 * Reads usage events in a time window, page by page. Fine for the early days;
 * move the sums into a SQL function once there are millions of rows.
 */
export async function usageRows(
  admin: AdminClient,
  opts: { fromIso: string; toIso?: string; firmId?: string; userId?: string; maxRows?: number },
): Promise<{ rows: UsageRow[]; truncated: boolean }> {
  const maxRows = opts.maxRows ?? 50_000;
  const rows: UsageRow[] = [];
  for (let from = 0; from < maxRows; from += PAGE) {
    let q = admin
      .from("usage_events")
      .select("user_id, firm_id, model, input_tokens, output_tokens, cost_usd, created_at")
      .gte("created_at", opts.fromIso)
      .order("id")
      .range(from, from + PAGE - 1);
    if (opts.toIso) q = q.lt("created_at", opts.toIso);
    if (opts.firmId) q = q.eq("firm_id", opts.firmId);
    if (opts.userId) q = q.eq("user_id", opts.userId);
    const { data, error } = await q;
    if (error) throw dbError(error, "Reading usage");
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return { rows, truncated: false };
  }
  return { rows, truncated: true };
}

export type UsageTotals = { tokens: number; inputTokens: number; outputTokens: number; answers: number; costUsd: number };

export function emptyTotals(): UsageTotals {
  return { tokens: 0, inputTokens: 0, outputTokens: 0, answers: 0, costUsd: 0 };
}

export function addRow(t: UsageTotals, r: UsageRow) {
  t.inputTokens += r.input_tokens ?? 0;
  t.outputTokens += r.output_tokens ?? 0;
  t.tokens += (r.input_tokens ?? 0) + (r.output_tokens ?? 0);
  t.answers += 1;
  t.costUsd += Number(r.cost_usd ?? 0);
}

export function groupUsage(rows: UsageRow[], key: (r: UsageRow) => string | null): Map<string, UsageTotals> {
  const out = new Map<string, UsageTotals>();
  for (const r of rows) {
    const k = key(r);
    if (k === null) continue;
    const t = out.get(k) ?? emptyTotals();
    addRow(t, r);
    out.set(k, t);
  }
  return out;
}

/** Parses ?from=&to= (dates or ISO times). Defaults to the last 30 days. */
export function parseWindow(params: URLSearchParams, now = new Date()): { fromIso: string; toIso: string } {
  const toRaw = params.get("to");
  const fromRaw = params.get("from");
  const to = toRaw && !Number.isNaN(Date.parse(toRaw)) ? new Date(toRaw) : now;
  const from =
    fromRaw && !Number.isNaN(Date.parse(fromRaw)) ? new Date(fromRaw) : new Date(to.getTime() - 30 * 86400_000);
  return { fromIso: from.toISOString(), toIso: to.toISOString() };
}
