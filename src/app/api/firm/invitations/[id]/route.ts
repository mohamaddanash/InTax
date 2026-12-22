import { requireFirmOwner } from "@/lib/api/context";
import { dbError, handler, ok, type Params } from "@/lib/api/http";
import { assertUuid, badRequest, notFound } from "@/lib/api/validation";

/** DELETE /api/firm/invitations/:id — owner only: revokes a pending invitation. */
export const DELETE = handler(async (_req, { params }: Params<{ id: string }>) => {
  const ctx = await requireFirmOwner();
  const id = assertUuid((await params).id);
  const { data: inv, error } = await ctx.db
    .from("invitations")
    .select("id, status")
    .eq("id", id)
    .eq("firm_id", ctx.firmId)
    .maybeSingle();
  if (error) throw dbError(error, "Loading the invitation");
  if (!inv) throw notFound("Invitation not found.");
  if (inv.status !== "pending") throw badRequest(`This invitation is already ${inv.status}.`);
  const { data, error: updateError } = await ctx.db
    .from("invitations")
    .update({ status: "revoked" })
    .eq("id", id)
    .select("id, email, status")
    .single();
  if (updateError || !data) throw dbError(updateError, "Revoking the invitation");
  return ok(data);
});
