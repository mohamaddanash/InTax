import { requireAdmin } from "@/lib/api/context";
import { handler, ok, readBody, type Params } from "@/lib/api/http";
import { assertUuid, badRequest, int, notFound, optStr } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { addLedgerEntries, getBalance } from "@/lib/tokens/wallet";

/** POST /api/admin/users/:id/tokens { delta, note? } — admin only: adds (or removes, if negative) tokens by hand. */
export const POST = handler(async (req, { params }: Params<{ id: string }>) => {
  const ctx = await requireAdmin();
  const userId = assertUuid((await params).id);
  const body = await readBody(req);
  const delta = int(body, "delta", { min: -1_000_000_000, max: 1_000_000_000 });
  if (delta === 0) throw badRequest("delta can't be 0.");
  const note = optStr(body, "note", { max: 500 }) ?? null;
  const admin = createAdminClient();
  const { data: user } = await admin.from("users").select("id").eq("id", userId).maybeSingle();
  if (!user) throw notFound("User not found.");
  const [entry] = await addLedgerEntries(admin, [
    { user_id: userId, delta, reason: "adjustment", note, created_by: ctx.userId },
  ]);
  return ok({ entry: entry ?? null, balance: await getBalance(admin, { userId }) });
});
