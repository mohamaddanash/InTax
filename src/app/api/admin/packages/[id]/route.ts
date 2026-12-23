import { requireAdmin } from "@/lib/api/context";
import { dbError, handler, noContent, ok, readBody, type Params } from "@/lib/api/http";
import { PACKAGE_AUDIENCES } from "@/lib/api/roles";
import { assertUuid, badRequest, notFound, nullableInt, optBool, optInt, optNumber, optOneOf, optStr } from "@/lib/api/validation";
import type { TablesUpdate } from "@/lib/database.types";

type Ctx = Params<{ id: string }>;

/** PATCH /api/admin/packages/:id — change name, price, tokens, audience, seats or turn it on/off. Admin only. */
export const PATCH = handler(async (req, { params }: Ctx) => {
  const ctx = await requireAdmin();
  const id = assertUuid((await params).id);
  const body = await readBody(req);
  const patch: TablesUpdate<"packages"> = {};
  const name = optStr(body, "name", { max: 120 });
  const audience = optOneOf(body, "audience", PACKAGE_AUDIENCES);
  const price = optNumber(body, "price", { min: 0 });
  const tokens = optInt(body, "tokens", { min: 1 });
  const currency = optStr(body, "currency", { min: 3, max: 3 });
  const maxSeats = nullableInt(body, "maxSeats", { min: 1 });
  const isActive = optBool(body, "isActive");
  if (name !== undefined) patch.name = name;
  if (audience !== undefined) patch.audience = audience;
  if (price !== undefined) patch.price = price;
  if (tokens !== undefined) patch.tokens = tokens;
  if (currency !== undefined) patch.currency = currency.toUpperCase();
  if (maxSeats !== undefined) patch.max_seats = maxSeats;
  if (isActive !== undefined) patch.is_active = isActive;
  if (Object.keys(patch).length === 0) throw badRequest("Nothing to change.");
  patch.updated_at = new Date().toISOString();

  const { data, error } = await ctx.db.from("packages").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) throw dbError(error, "Updating the package");
  if (!data) throw notFound("Package not found.");
  return ok(data);
});

/**
 * DELETE /api/admin/packages/:id — deletes a package nobody bought yet.
 * A package with purchases is turned off instead, so history stays intact.
 */
export const DELETE = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireAdmin();
  const id = assertUuid((await params).id);
  const { count, error: countError } = await ctx.db
    .from("purchases")
    .select("id", { count: "exact", head: true })
    .eq("package_id", id);
  if (countError) throw dbError(countError, "Checking purchases");
  if ((count ?? 0) > 0) {
    const { data, error } = await ctx.db
      .from("packages")
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw dbError(error, "Turning off the package");
    return ok({ deactivated: true, package: data });
  }
  const { error } = await ctx.db.from("packages").delete().eq("id", id);
  if (error) throw dbError(error, "Deleting the package");
  return noContent();
});
