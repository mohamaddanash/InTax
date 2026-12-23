import { requireFirmOwner } from "@/lib/api/context";
import { dbError, handler, ok, readBody } from "@/lib/api/http";
import { assertUuid, int, notFound, optStr } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { allocate } from "@/lib/tokens/wallet";

/**
 * POST /api/firm/allocations { userId, tokens, note? }
 * Owner only. A positive number gives the member tokens from the firm's balance;
 * a negative number takes unused tokens back. The owner can give tokens to themselves too.
 */
export const POST = handler(async (req) => {
  const ctx = await requireFirmOwner();
  const body = await readBody(req);
  const userId = assertUuid(body.userId, "userId");
  const tokens = int(body, "tokens", { min: -1_000_000_000, max: 1_000_000_000 });
  const note = optStr(body, "note", { max: 500 }) ?? null;
  const admin = createAdminClient();

  const { data: member, error } = await admin
    .from("users")
    .select("id")
    .eq("id", userId)
    .eq("firm_id", ctx.firmId)
    .maybeSingle();
  if (error) throw dbError(error, "Loading the member");
  if (!member) throw notFound("This person isn't in your firm.");

  const balances = await allocate(admin, { firmId: ctx.firmId, userId, tokens, createdBy: ctx.userId, note });
  return ok({ userId, tokens, ...balances });
});
