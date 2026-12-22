import { requireFirmOwner } from "@/lib/api/context";
import { dbError, handler, ok, readBody, type Params } from "@/lib/api/http";
import { assertUuid, badRequest, notFound, nullableInt } from "@/lib/api/validation";
import { createAdminClient, type AdminClient } from "@/lib/supabase/admin";
import { allocate, getBalance } from "@/lib/tokens/wallet";

type Ctx = Params<{ id: string }>;

async function loadMember(admin: AdminClient, firmId: string, userId: string) {
  const { data, error } = await admin
    .from("users")
    .select("id, name, display_name, email, firm_role, monthly_token_limit")
    .eq("id", userId)
    .eq("firm_id", firmId)
    .maybeSingle();
  if (error) throw dbError(error, "Loading the member");
  if (!data) throw notFound("This person isn't in your firm.");
  return data;
}

/** PATCH /api/firm/employees/:id { monthlyTokenLimit } — caps how much a member can use per month (null = no cap). */
export const PATCH = handler(async (req, { params }: Ctx) => {
  const ctx = await requireFirmOwner();
  const userId = assertUuid((await params).id);
  const monthlyTokenLimit = nullableInt(await readBody(req), "monthlyTokenLimit", { min: 0 });
  if (monthlyTokenLimit === undefined) throw badRequest("Send monthlyTokenLimit (a number, or null for no cap).");
  const admin = createAdminClient();
  await loadMember(admin, ctx.firmId, userId);
  const { data, error } = await admin
    .from("users")
    .update({ monthly_token_limit: monthlyTokenLimit })
    .eq("id", userId)
    .select("id, name, display_name, email, firm_role, monthly_token_limit")
    .single();
  if (error || !data) throw dbError(error, "Updating the member");
  return ok(data);
});

/**
 * DELETE /api/firm/employees/:id — removes an employee from the firm.
 * Their unused tokens go back to the firm. Their conversations stay theirs.
 */
export const DELETE = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireFirmOwner();
  const userId = assertUuid((await params).id);
  if (userId === ctx.userId) throw badRequest("The owner can't be removed from the firm.");
  const admin = createAdminClient();
  const member = await loadMember(admin, ctx.firmId, userId);
  if (member.firm_role === "owner") throw badRequest("The owner can't be removed from the firm.");

  const balance = await getBalance(admin, { userId });
  let returned = 0;
  if (balance > 0) {
    await allocate(admin, {
      firmId: ctx.firmId,
      userId,
      tokens: -balance,
      createdBy: ctx.userId,
      note: "Returned when the employee left the firm",
    });
    returned = balance;
  }

  const { error } = await admin
    .from("users")
    .update({ firm_id: null, firm_role: null, role: "user", monthly_token_limit: null })
    .eq("id", userId);
  if (error) throw dbError(error, "Removing the member");
  return ok({ removed: userId, tokensReturnedToFirm: returned });
});
