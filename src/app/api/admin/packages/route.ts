import { requireAdmin, requireStaff } from "@/lib/api/context";
import { created, dbError, handler, ok, readBody } from "@/lib/api/http";
import { PACKAGE_AUDIENCES } from "@/lib/api/roles";
import { int, oneOf, optBool, optInt, optNumber, optStr, str } from "@/lib/api/validation";

/** GET /api/admin/packages — every package, including inactive ones. Any staff role. */
export const GET = handler(async () => {
  const ctx = await requireStaff("sales", "data", "analytics");
  const { data, error } = await ctx.db.from("packages").select("*").order("created_at", { ascending: false });
  if (error) throw dbError(error, "Listing packages");
  return ok({ items: data ?? [] });
});

/** POST /api/admin/packages { name, audience, price, tokens, currency?, maxSeats?, isActive? } — admin only. */
export const POST = handler(async (req) => {
  const ctx = await requireAdmin();
  const body = await readBody(req);
  const { data, error } = await ctx.db
    .from("packages")
    .insert({
      name: str(body, "name", { max: 120 }),
      audience: oneOf(body, "audience", PACKAGE_AUDIENCES),
      price: optNumber(body, "price", { min: 0 }) ?? 0,
      tokens: int(body, "tokens", { min: 1 }),
      currency: (optStr(body, "currency", { min: 3, max: 3 }) ?? "USD").toUpperCase(),
      max_seats: optInt(body, "maxSeats", { min: 1 }) ?? null,
      is_active: optBool(body, "isActive") ?? true,
    })
    .select("*")
    .single();
  if (error || !data) throw dbError(error, "Creating the package");
  return created(data);
});
