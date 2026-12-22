import type { AdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/lib/database.types";
import { dbError } from "@/lib/api/http";
import { canMove, type PurchaseStatus } from "@/lib/api/roles";
import { badRequest, conflict } from "@/lib/api/validation";
import { addLedgerEntries } from "@/lib/tokens/wallet";

/**
 * Changes a purchase's status. Marking it paid adds its tokens to the buyer's
 * wallet (or the firm's, for firm purchases); refunding takes them back.
 * Each purchase can be credited and refunded at most once.
 */
export async function changePurchaseStatus(
  admin: AdminClient,
  purchase: Tables<"purchases">,
  to: PurchaseStatus,
  actorId: string,
) {
  if (purchase.status === to) return purchase;
  if (!canMove(purchase.status, to)) throw badRequest(`A ${purchase.status} purchase can't be marked ${to}.`);

  const reason = to === "paid" ? "purchase" : to === "refunded" ? "refund" : null;
  if (reason) {
    const { data: existing, error } = await admin
      .from("token_ledger")
      .select("id")
      .eq("purchase_id", purchase.id)
      .eq("reason", reason)
      .limit(1);
    if (error) throw dbError(error, "Checking the ledger");
    if (existing && existing.length > 0) throw conflict(`This purchase was already ${to === "paid" ? "credited" : "refunded"}.`);
  }

  const { data: updated, error: updateError } = await admin
    .from("purchases")
    .update({ status: to, ...(to === "paid" ? { paid_at: new Date().toISOString() } : {}) })
    .eq("id", purchase.id)
    .eq("status", purchase.status)
    .select("*")
    .maybeSingle();
  if (updateError) throw dbError(updateError, "Updating the purchase");
  if (!updated) throw conflict("Someone else changed this purchase. Reload and try again.");

  if (reason && purchase.tokens_granted > 0) {
    const wallet = purchase.firm_id
      ? { firm_id: purchase.firm_id, user_id: null }
      : { user_id: purchase.buyer_user_id, firm_id: null };
    try {
      await addLedgerEntries(admin, [
        {
          ...wallet,
          delta: reason === "purchase" ? purchase.tokens_granted : -purchase.tokens_granted,
          reason,
          purchase_id: purchase.id,
          created_by: actorId,
        },
      ]);
    } catch (err) {
      await admin.from("purchases").update({ status: purchase.status, paid_at: purchase.paid_at }).eq("id", purchase.id);
      throw err;
    }
  }
  return updated;
}
