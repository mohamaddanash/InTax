import { connection } from "next/server";
import { dbError, handler, ok } from "@/lib/api/http";
import { PACKAGE_AUDIENCES } from "@/lib/api/roles";
import { badRequest } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * GET /api/packages?audience=student|user|accountant|firm
 * Active packages, cheapest first. Public, so the pricing page works before sign-in.
 */
export const GET = handler(async (req) => {
  await connection();
  const audience = req.nextUrl.searchParams.get("audience");
  if (audience && !(PACKAGE_AUDIENCES as readonly string[]).includes(audience)) {
    throw badRequest(`audience must be one of: ${PACKAGE_AUDIENCES.join(", ")}.`);
  }
  let query = createAdminClient()
    .from("packages")
    .select("id, name, audience, price, currency, tokens, max_seats")
    .eq("is_active", true)
    .order("price", { ascending: true });
  if (audience) query = query.eq("audience", audience);
  const { data, error } = await query;
  if (error) throw dbError(error, "Listing packages");
  return ok({ items: data ?? [] });
});
