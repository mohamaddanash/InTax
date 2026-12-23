import { requireFirmOwner } from "@/lib/api/context";
import { handler, ok } from "@/lib/api/http";
import { listMembers } from "@/lib/firms";
import { createAdminClient } from "@/lib/supabase/admin";

/** GET /api/firm/employees — owner only: members with balance and this month's usage. */
export const GET = handler(async () => {
  const ctx = await requireFirmOwner();
  return ok({ items: await listMembers(createAdminClient(), ctx.firmId) });
});
