import { requireAdmin, requireStaff } from "@/lib/api/context";
import { dbError, handler, ok, readBody, type Params } from "@/lib/api/http";
import { USER_ROLES } from "@/lib/api/roles";
import { assertUuid, badRequest, forbidden, notFound, nullableInt, optBool, optOneOf, optStr } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { monthStartIso } from "@/lib/tokens/limits";
import { getBalance, usageSince } from "@/lib/tokens/wallet";
import type { Tables, TablesUpdate } from "@/lib/database.types";

type Ctx = Params<{ id: string }>;

const BLOCK_DURATION = "876000h"; // about 100 years

async function blockedState(admin: ReturnType<typeof createAdminClient>, userId: string) {
  const { data } = await admin.auth.admin.getUserById(userId);
  const until = (data?.user as { banned_until?: string | null } | undefined)?.banned_until ?? null;
  return { blocked: !!until && Date.parse(until) > Date.now(), blockedUntil: until };
}

/** GET /api/admin/users/:id — profile, staff role, balance, usage and recent purchases. */
export const GET = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireStaff("sales", "analytics");
  const id = assertUuid((await params).id);
  const admin = createAdminClient();

  if (ctx.staffRole === "sales") {
    const { count } = await admin
      .from("purchases")
      .select("id", { count: "exact", head: true })
      .eq("buyer_user_id", id)
      .eq("sales_staff_id", ctx.userId);
    if (!count) throw forbidden("You can only see customers you handle.");
  }

  const { data: user, error } = await admin.from("users").select("*").eq("id", id).maybeSingle();
  if (error) throw dbError(error, "Loading the user");
  if (!user) throw notFound("User not found.");

  const [staff, balance, usedThisMonth, purchases, block] = await Promise.all([
    admin.from("staff").select("staff_role").eq("user_id", id).maybeSingle(),
    getBalance(admin, { userId: id }),
    usageSince(admin, { userId: id }, monthStartIso(new Date())),
    admin
      .from("purchases")
      .select("id, package_id, amount_paid, currency, tokens_granted, status, created_at, paid_at, sales_staff_id")
      .eq("buyer_user_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
    blockedState(admin, id),
  ]);

  return ok({
    ...user,
    staffRole: staff.data?.staff_role ?? null,
    tokens: { balance, usedThisMonth, monthlyLimit: user.monthly_token_limit },
    purchases: purchases.data ?? [],
    ...block,
  });
});

/**
 * PATCH /api/admin/users/:id { role?, monthlyTokenLimit?, name?, blocked? } — admin only.
 * blocked: true signs them out everywhere and stops new sign-ins; false lifts it.
 */
export const PATCH = handler(async (req, { params }: Ctx) => {
  const ctx = await requireAdmin();
  const id = assertUuid((await params).id);
  const body = await readBody(req);
  const role = optOneOf(body, "role", USER_ROLES);
  const monthlyTokenLimit = nullableInt(body, "monthlyTokenLimit", { min: 0 });
  const name = optStr(body, "name", { max: 120 });
  const blocked = optBool(body, "blocked");
  if (blocked === true && id === ctx.userId) throw badRequest("You can't block yourself.");

  const patch: TablesUpdate<"users"> = {};
  if (role !== undefined) patch.role = role;
  if (monthlyTokenLimit !== undefined) patch.monthly_token_limit = monthlyTokenLimit;
  if (name !== undefined) patch.name = name;
  if (Object.keys(patch).length === 0 && blocked === undefined) throw badRequest("Nothing to change.");

  const admin = createAdminClient();
  let user: Tables<"users">;
  if (Object.keys(patch).length > 0) {
    const { data, error } = await ctx.db.from("users").update(patch).eq("id", id).select("*").maybeSingle();
    if (error) throw dbError(error, "Updating the user");
    if (!data) throw notFound("User not found.");
    user = data;
  } else {
    const { data } = await admin.from("users").select("*").eq("id", id).maybeSingle();
    if (!data) throw notFound("User not found.");
    user = data;
  }

  if (blocked !== undefined) {
    const { error } = await admin.auth.admin.updateUserById(id, { ban_duration: blocked ? BLOCK_DURATION : "none" });
    if (error) throw dbError({ message: error.message }, blocked ? "Blocking the user" : "Unblocking the user");
  }

  return ok({ ...user, ...(await blockedState(admin, id)) });
});
