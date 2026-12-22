import { requireUser } from "@/lib/api/context";
import { created, dbError, handler, readBody } from "@/lib/api/http";
import { conflict, optStr, str } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/firms { name, city? }
 * Creates a firm with the caller as its owner. Employees are then invited by email.
 */
export const POST = handler(async (req) => {
  const ctx = await requireUser();
  const body = await readBody(req);
  const name = str(body, "name", { max: 160 });
  const city = optStr(body, "city", { max: 120 }) ?? null;
  if (ctx.profile.firm_id) throw conflict("You already belong to a firm.");

  const admin = createAdminClient();
  const { data: firm, error } = await admin
    .from("firms")
    .insert({ name, city, owner_id: ctx.userId })
    .select("id, name, city, owner_id, monthly_token_limit, created_at")
    .single();
  if (error || !firm) throw dbError(error, "Creating the firm");

  const { error: userError } = await admin
    .from("users")
    .update({ firm_id: firm.id, firm_role: "owner", role: "firm" })
    .eq("id", ctx.userId);
  if (userError) {
    await admin.from("firms").delete().eq("id", firm.id);
    throw dbError(userError, "Making you the firm's owner");
  }
  return created(firm);
});
