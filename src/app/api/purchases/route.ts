import { requireUser } from "@/lib/api/context";
import { created, dbError, handler, ok, readBody } from "@/lib/api/http";
import { assertUuid, badRequest, forbidden, notFound, optStr, pagination } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";

/** GET /api/purchases — the caller's purchases (and their firm's, for firm owners). */
export const GET = handler(async (req) => {
  const ctx = await requireUser();
  const { limit, offset, from, to } = pagination(req.nextUrl.searchParams);
  let query = ctx.db
    .from("purchases")
    .select("id, package_id, firm_id, amount_paid, currency, tokens_granted, status, created_at, paid_at, packages(name)", {
      count: "exact",
    })
    .order("created_at", { ascending: false })
    .range(from, to);
  // Staff can see more through RLS, but this route only shows the caller's own purchases.
  const ownedFirmId = ctx.profile.firm_role === "owner" ? ctx.profile.firm_id : null;
  query = ownedFirmId
    ? query.or(`buyer_user_id.eq.${ctx.userId},firm_id.eq.${ownedFirmId}`)
    : query.eq("buyer_user_id", ctx.userId);
  const { data, error, count } = await query;
  if (error) throw dbError(error, "Listing purchases");
  return ok({ items: data ?? [], total: count ?? 0, limit, offset });
});

/**
 * POST /api/purchases { packageId, notes? }
 * Records that the caller wants a package. No money moves here: the purchase stays
 * "pending" until sales or an admin marks it paid, which adds the tokens.
 * Firm packages go to the caller's firm and need the firm's owner.
 */
export const POST = handler(async (req) => {
  const ctx = await requireUser();
  const body = await readBody(req);
  const packageId = assertUuid(body.packageId, "packageId");
  const notes = optStr(body, "notes", { max: 1000 }) ?? null;
  const admin = createAdminClient();

  const { data: pkg, error } = await admin
    .from("packages")
    .select("id, audience, price, currency, tokens, is_active")
    .eq("id", packageId)
    .maybeSingle();
  if (error) throw dbError(error, "Loading the package");
  if (!pkg || !pkg.is_active) throw notFound("Package not found.");

  let firmId: string | null = null;
  if (pkg.audience === "firm") {
    if (!ctx.profile.firm_id) throw badRequest("Create your firm first (POST /api/firms), then buy a firm package.");
    if (ctx.profile.firm_role !== "owner") throw forbidden("Only the firm's owner can buy firm packages.");
    firmId = ctx.profile.firm_id;
  }

  const { data, error: insertError } = await admin
    .from("purchases")
    .insert({
      package_id: pkg.id,
      buyer_user_id: ctx.userId,
      firm_id: firmId,
      amount_paid: pkg.price,
      currency: pkg.currency,
      tokens_granted: pkg.tokens,
      status: "pending",
      notes,
    })
    .select("id, package_id, firm_id, amount_paid, currency, tokens_granted, status, created_at")
    .single();
  if (insertError || !data) throw dbError(insertError, "Recording the purchase");
  return created(data);
});
