import { requireStaff } from "@/lib/api/context";
import { dbError, handler, ok } from "@/lib/api/http";
import { USER_ROLES } from "@/lib/api/roles";
import { escapeLike, likePattern, pagination } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserBalances } from "@/lib/tokens/wallet";

/**
 * GET /api/admin/users?q=&role=&firmId=&email=&limit=&offset=
 * Admin and analytics see everyone. Sales see only the customers they handle,
 * plus an exact ?email= lookup to find a new customer.
 */
export const GET = handler(async (req) => {
  const ctx = await requireStaff("sales", "analytics");
  const params = req.nextUrl.searchParams;
  const { limit, offset, from, to } = pagination(params);
  const admin = createAdminClient();

  let query = admin
    .from("users")
    .select("id, name, display_name, email, role, firm_id, firm_role, locale, monthly_token_limit, created_at", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range(from, to);

  const exactEmail = params.get("email");
  if (ctx.staffRole === "sales") {
    if (exactEmail) {
      query = query.ilike("email", escapeLike(exactEmail.trim()));
    } else {
      const { data: handled, error } = await admin
        .from("purchases")
        .select("buyer_user_id")
        .eq("sales_staff_id", ctx.userId);
      if (error) throw dbError(error, "Loading your customers");
      const ids = [...new Set((handled ?? []).map((p) => p.buyer_user_id))];
      if (ids.length === 0) return ok({ items: [], total: 0, limit, offset });
      query = query.in("id", ids);
    }
  } else if (exactEmail) {
    query = query.ilike("email", escapeLike(exactEmail.trim()));
  }

  const q = params.get("q");
  if (q && q.trim()) {
    const p = likePattern(q);
    query = query.or(`name.ilike.${p},email.ilike.${p}`);
  }
  const role = params.get("role");
  if (role && (USER_ROLES as readonly string[]).includes(role)) query = query.eq("role", role);
  const firmId = params.get("firmId");
  if (firmId) query = query.eq("firm_id", firmId);

  const { data, error, count } = await query;
  if (error) throw dbError(error, "Listing users");
  const balances = await getUserBalances(admin, (data ?? []).map((u) => u.id));
  return ok({
    items: (data ?? []).map((u) => ({ ...u, balance: balances.get(u.id) ?? 0 })),
    total: count ?? 0,
    limit,
    offset,
  });
});
