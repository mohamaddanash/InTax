import { requireStaff } from "@/lib/api/context";
import { dbError, handler, ok } from "@/lib/api/http";
import { likePattern, pagination } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";

/** GET /api/admin/firms?q= — admin and analytics: firms with their shared balance and member count. */
export const GET = handler(async (req) => {
  await requireStaff("analytics");
  const params = req.nextUrl.searchParams;
  const { limit, offset, from, to } = pagination(params);
  const admin = createAdminClient();
  let query = admin
    .from("firms")
    .select("id, name, city, owner_id, monthly_token_limit, created_at", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  const q = params.get("q");
  if (q && q.trim()) query = query.ilike("name", likePattern(q));
  const { data, error, count } = await query;
  if (error) throw dbError(error, "Listing firms");

  const ids = (data ?? []).map((f) => f.id);
  const [balances, members] = ids.length
    ? await Promise.all([
        admin.from("token_balances").select("firm_id, balance").in("firm_id", ids).is("user_id", null),
        admin.from("users").select("firm_id").in("firm_id", ids),
      ])
    : [null, null];
  const balanceBy = new Map((balances?.data ?? []).map((b) => [b.firm_id as string, Number(b.balance ?? 0)] as const));
  const membersBy = new Map<string, number>();
  for (const m of members?.data ?? []) if (m.firm_id) membersBy.set(m.firm_id, (membersBy.get(m.firm_id) ?? 0) + 1);

  return ok({
    items: (data ?? []).map((f) => ({ ...f, balance: balanceBy.get(f.id) ?? 0, members: membersBy.get(f.id) ?? 0 })),
    total: count ?? 0,
    limit,
    offset,
  });
});
