import { requireStaff } from "@/lib/api/context";
import { handler, ok } from "@/lib/api/http";
import { badRequest } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { emptyTotals, addRow, groupUsage, parseWindow, usageRows } from "@/lib/usage";

const GROUPS = ["user", "firm", "day", "model"] as const;

/**
 * GET /api/admin/usage?groupBy=user|firm|day|model&from=&to=&firmId=&userId=
 * Admin and analytics: token usage in a window (last 30 days by default), grouped.
 */
export const GET = handler(async (req) => {
  await requireStaff("analytics");
  const params = req.nextUrl.searchParams;
  const groupBy = (params.get("groupBy") ?? "user") as (typeof GROUPS)[number];
  if (!GROUPS.includes(groupBy)) throw badRequest(`groupBy must be one of: ${GROUPS.join(", ")}.`);
  const { fromIso, toIso } = parseWindow(params);
  const admin = createAdminClient();

  const { rows, truncated } = await usageRows(admin, {
    fromIso,
    toIso,
    firmId: params.get("firmId") ?? undefined,
    userId: params.get("userId") ?? undefined,
  });

  const totals = emptyTotals();
  for (const r of rows) addRow(totals, r);

  const keyFn =
    groupBy === "user"
      ? (r: (typeof rows)[number]) => r.user_id
      : groupBy === "firm"
        ? (r: (typeof rows)[number]) => r.firm_id
        : groupBy === "model"
          ? (r: (typeof rows)[number]) => r.model
          : (r: (typeof rows)[number]) => r.created_at.slice(0, 10);
  const groups = groupUsage(rows, keyFn);

  // Attach names for users and firms.
  const names = new Map<string, string>();
  const keys = [...groups.keys()];
  if (keys.length && groupBy === "user") {
    const { data } = await admin.from("users").select("id, display_name, name, email").in("id", keys);
    for (const u of data ?? []) names.set(u.id, `${u.display_name ?? u.name} <${u.email}>`);
  } else if (keys.length && groupBy === "firm") {
    const { data } = await admin.from("firms").select("id, name").in("id", keys);
    for (const f of data ?? []) names.set(f.id, f.name);
  }

  const items = [...groups.entries()]
    .map(([key, t]) => ({ key, label: names.get(key) ?? key, ...t }))
    .sort((a, b) => (groupBy === "day" ? a.key.localeCompare(b.key) : b.tokens - a.tokens));

  return ok({ from: fromIso, to: toIso, groupBy, totals, items, truncated });
});
