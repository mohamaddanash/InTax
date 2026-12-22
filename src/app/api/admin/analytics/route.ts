import { requireStaff } from "@/lib/api/context";
import { dbError, handler, ok } from "@/lib/api/http";
import { INPUT_TYPES, USER_ROLES } from "@/lib/api/roles";
import { createAdminClient } from "@/lib/supabase/admin";
import { addRow, emptyTotals, groupUsage, parseWindow, usageRows } from "@/lib/usage";

type CountResult = { count: number | null; error: { message: string; code?: string } | null };

async function headCount(label: string, query: PromiseLike<CountResult>): Promise<number> {
  const { count, error } = await query;
  if (error) throw dbError(error, `Counting ${label}`);
  return count ?? 0;
}

const HEAD = { count: "exact", head: true } as const;

/**
 * GET /api/admin/analytics?from=&to=
 * Admin and analytics: who is active and which features get used, for the dashboard.
 * Defaults to the last 30 days.
 */
export const GET = handler(async (req) => {
  await requireStaff("analytics");
  const { fromIso, toIso } = parseWindow(req.nextUrl.searchParams);
  const admin = createAdminClient();

  const [usersByRole, questionsByType, totals, usage] = await Promise.all([
    Promise.all(
      USER_ROLES.map(
        async (role) =>
          [role, await headCount("users", admin.from("users").select("id", HEAD).eq("role", role))] as const,
      ),
    ),
    Promise.all(
      INPUT_TYPES.map(
        async (t) =>
          [
            t,
            await headCount(
              "questions",
              admin
                .from("messages")
                .select("id", HEAD)
                .eq("role", "user")
                .eq("input_type", t)
                .gte("created_at", fromIso)
                .lt("created_at", toIso),
            ),
          ] as const,
      ),
    ),
    Promise.all([
      headCount("users", admin.from("users").select("id", HEAD)),
      headCount("new users", admin.from("users").select("id", HEAD).gte("created_at", fromIso).lt("created_at", toIso)),
      headCount("firms", admin.from("firms").select("id", HEAD)),
      headCount(
        "conversations",
        admin.from("conversations").select("id", HEAD).gte("created_at", fromIso).lt("created_at", toIso),
      ),
      headCount("uploads", admin.from("uploads").select("id", HEAD).gte("created_at", fromIso).lt("created_at", toIso)),
      headCount(
        "thumbs up",
        admin.from("feedback").select("id", HEAD).eq("rating", "up").gte("created_at", fromIso).lt("created_at", toIso),
      ),
      headCount(
        "thumbs down",
        admin.from("feedback").select("id", HEAD).eq("rating", "down").gte("created_at", fromIso).lt("created_at", toIso),
      ),
      headCount(
        "paid purchases",
        admin.from("purchases").select("id", HEAD).eq("status", "paid").gte("created_at", fromIso).lt("created_at", toIso),
      ),
    ]),
    usageRows(admin, { fromIso, toIso }),
  ]);

  const [allUsers, newUsers, firms, conversations, uploads, thumbsUp, thumbsDown, paidPurchases] = totals;
  const tokenTotals = emptyTotals();
  for (const r of usage.rows) addRow(tokenTotals, r);
  const byUser = groupUsage(usage.rows, (r) => r.user_id);
  const top = [...byUser.entries()].sort((a, b) => b[1].tokens - a[1].tokens).slice(0, 10);

  const userById = new Map<string, { display_name: string | null; name: string; email: string; role: string }>();
  if (top.length) {
    const { data } = await admin
      .from("users")
      .select("id, display_name, name, email, role")
      .in(
        "id",
        top.map(([id]) => id),
      );
    for (const u of data ?? []) userById.set(u.id, u);
  }

  return ok({
    from: fromIso,
    to: toIso,
    users: {
      total: allUsers,
      newInWindow: newUsers,
      activeInWindow: byUser.size,
      byRole: Object.fromEntries(usersByRole),
    },
    firms: { total: firms },
    features: {
      questionsByInputType: Object.fromEntries(questionsByType),
      conversationsStarted: conversations,
      uploads,
      feedback: { up: thumbsUp, down: thumbsDown },
      paidPurchases,
    },
    tokens: tokenTotals,
    topUsers: top.map(([id, t]) => {
      const u = userById.get(id);
      return { userId: id, name: u?.display_name ?? u?.name ?? null, email: u?.email ?? null, role: u?.role ?? null, ...t };
    }),
    truncated: usage.truncated,
  });
});
