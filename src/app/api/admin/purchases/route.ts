import { requireStaff } from "@/lib/api/context";
import { created, dbError, handler, ok, readBody } from "@/lib/api/http";
import { PURCHASE_STATUSES } from "@/lib/api/roles";
import {
  assertUuid,
  badRequest,
  escapeLike,
  notFound,
  optNumber,
  optOneOf,
  optStr,
  optUuid,
  pagination,
} from "@/lib/api/validation";
import { changePurchaseStatus } from "@/lib/purchases";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/admin/purchases?status=&limit=&offset=
 * Admins see every purchase; sales see only the ones they handle (RLS enforces this).
 */
export const GET = handler(async (req) => {
  const ctx = await requireStaff("sales");
  const params = req.nextUrl.searchParams;
  const { limit, offset, from, to } = pagination(params);
  let query = ctx.db
    .from("purchases")
    .select("*, packages(name, audience), users!purchases_buyer_user_id_fkey(name, email)", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (ctx.staffRole === "sales") query = query.eq("sales_staff_id", ctx.userId);
  const status = params.get("status");
  if (status && (PURCHASE_STATUSES as readonly string[]).includes(status)) query = query.eq("status", status);
  const { data, error, count } = await query;
  if (error) throw dbError(error, "Listing purchases");
  return ok({ items: data ?? [], total: count ?? 0, limit, offset });
});

/**
 * POST /api/admin/purchases { packageId, buyerEmail | buyerUserId, amountPaid?, status?, notes? }
 * Sales or admin record a sale for a customer. With status "paid" the tokens are added right away.
 * For firm packages the tokens go to the buyer's firm.
 */
export const POST = handler(async (req) => {
  const ctx = await requireStaff("sales");
  const body = await readBody(req);
  const packageId = assertUuid(body.packageId, "packageId");
  const buyerUserId = optUuid(body, "buyerUserId");
  const buyerEmail = optStr(body, "buyerEmail", { max: 320 })?.toLowerCase();
  if (!buyerUserId && !buyerEmail) throw badRequest("Send buyerEmail or buyerUserId.");
  const status = optOneOf(body, "status", ["pending", "paid"] as const) ?? "pending";
  const notes = optStr(body, "notes", { max: 1000 }) ?? null;
  const admin = createAdminClient();

  const { data: pkg } = await admin.from("packages").select("*").eq("id", packageId).maybeSingle();
  if (!pkg) throw notFound("Package not found.");

  const lookup = admin.from("users").select("id, firm_id, firm_role");
  const { data: buyer } = buyerUserId
    ? await lookup.eq("id", buyerUserId).maybeSingle()
    : await lookup.ilike("email", escapeLike(buyerEmail as string)).maybeSingle();
  if (!buyer) throw notFound("No account with that email. Ask the customer to sign up first.");

  let firmId: string | null = null;
  if (pkg.audience === "firm") {
    if (!buyer.firm_id) throw badRequest("This customer has no firm yet. They create it with POST /api/firms.");
    firmId = buyer.firm_id;
  }

  const { data: purchase, error } = await ctx.db
    .from("purchases")
    .insert({
      package_id: pkg.id,
      buyer_user_id: buyer.id,
      firm_id: firmId,
      sales_staff_id: ctx.staffRole === "sales" ? ctx.userId : (optUuid(body, "salesStaffId") ?? null),
      amount_paid: optNumber(body, "amountPaid", { min: 0 }) ?? pkg.price,
      currency: pkg.currency,
      tokens_granted: pkg.tokens,
      status: "pending",
      notes,
    })
    .select("*")
    .single();
  if (error || !purchase) throw dbError(error, "Recording the sale");

  const result = status === "paid" ? await changePurchaseStatus(admin, purchase, "paid", ctx.userId) : purchase;
  return created(result);
});
