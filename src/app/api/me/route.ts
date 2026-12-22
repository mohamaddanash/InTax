import { requireUser } from "@/lib/api/context";
import { dbError, handler, ok, readBody } from "@/lib/api/http";
import { LOCALES } from "@/lib/api/roles";
import { badRequest, optOneOf, optStr } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { monthStartIso } from "@/lib/tokens/limits";
import { getBalance, usageSince } from "@/lib/tokens/wallet";

/** GET /api/me — profile, staff role, firm, token balance and this month's usage. */
export const GET = handler(async () => {
  const ctx = await requireUser();
  const admin = createAdminClient();
  const firmId = ctx.profile.firm_id;

  const [balance, monthUsed, firmRes] = await Promise.all([
    getBalance(admin, { userId: ctx.userId }),
    usageSince(admin, { userId: ctx.userId }, monthStartIso(new Date())),
    firmId
      ? ctx.db.from("firms").select("id, name, city, owner_id, monthly_token_limit").eq("id", firmId).maybeSingle()
      : Promise.resolve(null),
  ]);

  const firm = firmRes?.data ?? null;
  return ok({
    profile: ctx.profile,
    staffRole: ctx.staffRole,
    firm: firm ? { ...firm, isOwner: firm.owner_id === ctx.userId } : null,
    tokens: {
      balance,
      usedThisMonth: monthUsed,
      monthlyLimit: ctx.profile.monthly_token_limit,
      freeUsage: ctx.profile.role === "tester",
    },
  });
});

/** PATCH /api/me { name?, locale? } — updates the caller's own profile. */
export const PATCH = handler(async (req) => {
  const ctx = await requireUser();
  const body = await readBody(req);
  const name = optStr(body, "name", { max: 120 });
  const locale = optOneOf(body, "locale", LOCALES);
  if (name === undefined && locale === undefined) throw badRequest("Send name or locale.");

  const { data, error } = await ctx.db
    .from("users")
    .update({ ...(name !== undefined ? { name } : {}), ...(locale !== undefined ? { locale } : {}) })
    .eq("id", ctx.userId)
    .select("*")
    .single();
  if (error || !data) throw dbError(error, "Updating your profile");
  return ok(data);
});
