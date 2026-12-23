import { requireAdmin, requireStaff } from "@/lib/api/context";
import { dbError, handler, ok, readBody, type Params } from "@/lib/api/http";
import { assertUuid, badRequest, notFound, nullableInt, nullableStr, optStr } from "@/lib/api/validation";
import { listMembers } from "@/lib/firms";
import { createAdminClient } from "@/lib/supabase/admin";
import { monthStartIso } from "@/lib/tokens/limits";
import { getBalance, usageSince } from "@/lib/tokens/wallet";
import type { TablesUpdate } from "@/lib/database.types";

type Ctx = Params<{ id: string }>;

/** GET /api/admin/firms/:id — admin and analytics: the firm, its balance, usage and members. */
export const GET = handler(async (_req, { params }: Ctx) => {
  await requireStaff("analytics");
  const id = assertUuid((await params).id);
  const admin = createAdminClient();
  const { data: firm, error } = await admin.from("firms").select("*").eq("id", id).maybeSingle();
  if (error) throw dbError(error, "Loading the firm");
  if (!firm) throw notFound("Firm not found.");
  const [balance, usedThisMonth, members] = await Promise.all([
    getBalance(admin, { firmId: id }),
    usageSince(admin, { firmId: id }, monthStartIso(new Date())),
    listMembers(admin, id),
  ]);
  return ok({ ...firm, tokens: { balance, usedThisMonth }, members });
});

/** PATCH /api/admin/firms/:id { name?, city?, monthlyTokenLimit? } — admin only. */
export const PATCH = handler(async (req, { params }: Ctx) => {
  const ctx = await requireAdmin();
  const id = assertUuid((await params).id);
  const body = await readBody(req);
  const patch: TablesUpdate<"firms"> = {};
  const name = optStr(body, "name", { max: 160 });
  const city = nullableStr(body, "city", { max: 120 });
  const limit = nullableInt(body, "monthlyTokenLimit", { min: 0 });
  if (name !== undefined) patch.name = name;
  if (city !== undefined) patch.city = city;
  if (limit !== undefined) patch.monthly_token_limit = limit;
  if (Object.keys(patch).length === 0) throw badRequest("Nothing to change.");
  const { data, error } = await ctx.db.from("firms").update(patch).eq("id", id).select("*").maybeSingle();
  if (error) throw dbError(error, "Updating the firm");
  if (!data) throw notFound("Firm not found.");
  return ok(data);
});
