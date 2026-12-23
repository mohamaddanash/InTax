import { requireAdmin } from "@/lib/api/context";
import { handler, ok, readBody, type Params } from "@/lib/api/http";
import { assertUuid, badRequest, int, notFound, optStr } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { addLedgerEntries, getBalance } from "@/lib/tokens/wallet";

/** POST /api/admin/firms/:id/tokens { delta, note? } — admin only: adjusts a firm's shared balance by hand. */
export const POST = handler(async (req, { params }: Params<{ id: string }>) => {
  const ctx = await requireAdmin();
  const firmId = assertUuid((await params).id);
  const body = await readBody(req);
  const delta = int(body, "delta", { min: -1_000_000_000, max: 1_000_000_000 });
  if (delta === 0) throw badRequest("delta can't be 0.");
  const note = optStr(body, "note", { max: 500 }) ?? null;
  const admin = createAdminClient();
  const { data: firm } = await admin.from("firms").select("id").eq("id", firmId).maybeSingle();
  if (!firm) throw notFound("Firm not found.");
  const [entry] = await addLedgerEntries(admin, [
    { firm_id: firmId, delta, reason: "adjustment", note, created_by: ctx.userId },
  ]);
  return ok({ entry: entry ?? null, balance: await getBalance(admin, { firmId }) });
});
