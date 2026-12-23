import { requireUser } from "@/lib/api/context";
import { dbError, handler, ok } from "@/lib/api/http";
import { pagination } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getBalance } from "@/lib/tokens/wallet";

/** GET /api/tokens?limit=&offset= — the caller's balance and token history (purchases, usage, allocations). */
export const GET = handler(async (req) => {
  const ctx = await requireUser();
  const { limit, offset, from, to } = pagination(req.nextUrl.searchParams, { limit: 50, max: 200 });
  const [balance, ledger] = await Promise.all([
    getBalance(createAdminClient(), { userId: ctx.userId }),
    ctx.db
      .from("token_ledger")
      .select("id, delta, reason, note, purchase_id, usage_event_id, created_at", { count: "exact" })
      .eq("user_id", ctx.userId)
      .order("created_at", { ascending: false })
      .range(from, to),
  ]);
  if (ledger.error) throw dbError(ledger.error, "Loading token history");
  return ok({ balance, items: ledger.data ?? [], total: ledger.count ?? 0, limit, offset });
});
