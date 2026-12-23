import { requireFirmOwner, requireUser } from "@/lib/api/context";
import { dbError, handler, ok, readBody } from "@/lib/api/http";
import { badRequest, forbidden, nullableInt, nullableStr, optStr } from "@/lib/api/validation";
import { listMembers } from "@/lib/firms";
import { createAdminClient } from "@/lib/supabase/admin";
import { monthStartIso } from "@/lib/tokens/limits";
import { getBalance, usageSince } from "@/lib/tokens/wallet";

/**
 * GET /api/firm — the caller's firm. Owners also get the shared balance,
 * this month's usage and every member with their tokens.
 */
export const GET = handler(async () => {
  const ctx = await requireUser();
  const firmId = ctx.profile.firm_id;
  if (!firmId) throw forbidden("You are not part of a firm.");
  const admin = createAdminClient();

  const { data: firm, error } = await admin
    .from("firms")
    .select("id, name, city, owner_id, monthly_token_limit, created_at")
    .eq("id", firmId)
    .single();
  if (error || !firm) throw dbError(error, "Loading the firm");

  const isOwner = firm.owner_id === ctx.userId;
  if (!isOwner) return ok({ firm, isOwner });

  const [balance, usedThisMonth, members] = await Promise.all([
    getBalance(admin, { firmId }),
    usageSince(admin, { firmId }, monthStartIso(new Date())),
    listMembers(admin, firmId),
  ]);
  const allocated = members.reduce((sum, m) => sum + m.balance, 0);
  return ok({ firm, isOwner, tokens: { balance, allocatedToMembers: allocated, usedThisMonth }, members });
});

/** PATCH /api/firm { name?, city?, monthlyTokenLimit? } — owner only. Renaming re-tags every member's display name. */
export const PATCH = handler(async (req) => {
  const ctx = await requireFirmOwner();
  const body = await readBody(req);
  const name = optStr(body, "name", { max: 160 });
  const city = nullableStr(body, "city", { max: 120 });
  const monthlyTokenLimit = nullableInt(body, "monthlyTokenLimit", { min: 0 });
  if (name === undefined && city === undefined && monthlyTokenLimit === undefined) {
    throw badRequest("Send name, city or monthlyTokenLimit.");
  }
  const { data, error } = await createAdminClient()
    .from("firms")
    .update({
      ...(name !== undefined ? { name } : {}),
      ...(city !== undefined ? { city } : {}),
      ...(monthlyTokenLimit !== undefined ? { monthly_token_limit: monthlyTokenLimit } : {}),
    })
    .eq("id", ctx.firmId)
    .select("id, name, city, owner_id, monthly_token_limit, created_at")
    .single();
  if (error || !data) throw dbError(error, "Updating the firm");
  return ok(data);
});
