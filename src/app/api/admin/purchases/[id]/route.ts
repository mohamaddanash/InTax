import { requireStaff } from "@/lib/api/context";
import { dbError, handler, ok, readBody, type Params } from "@/lib/api/http";
import { PURCHASE_STATUSES } from "@/lib/api/roles";
import { assertUuid, badRequest, forbidden, notFound, nullableStr, optNumber, optOneOf, optUuid } from "@/lib/api/validation";
import { changePurchaseStatus } from "@/lib/purchases";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TablesUpdate } from "@/lib/database.types";

/**
 * PATCH /api/admin/purchases/:id { status?, amountPaid?, notes?, salesStaffId? }
 * status: pending → paid adds the tokens; paid → refunded takes them back;
 * pending → cancelled. Sales can change only their own purchases; only admins reassign them.
 */
export const PATCH = handler(async (req, { params }: Params<{ id: string }>) => {
  const ctx = await requireStaff("sales");
  const id = assertUuid((await params).id);
  const body = await readBody(req);
  const admin = createAdminClient();

  const { data: purchase, error } = await admin.from("purchases").select("*").eq("id", id).maybeSingle();
  if (error) throw dbError(error, "Loading the purchase");
  if (!purchase) throw notFound("Purchase not found.");
  if (!ctx.isAdmin && purchase.sales_staff_id !== ctx.userId) throw forbidden("You can only change purchases you handle.");

  const status = optOneOf(body, "status", PURCHASE_STATUSES);
  const amountPaid = optNumber(body, "amountPaid", { min: 0 });
  const notes = nullableStr(body, "notes", { max: 1000 });
  const salesStaffId = body.salesStaffId === null ? null : optUuid(body, "salesStaffId");
  if (salesStaffId !== undefined && !ctx.isAdmin) throw forbidden("Only admins can reassign a purchase.");

  const patch: TablesUpdate<"purchases"> = {};
  if (amountPaid !== undefined) patch.amount_paid = amountPaid;
  if (notes !== undefined) patch.notes = notes;
  if (salesStaffId !== undefined) patch.sales_staff_id = salesStaffId;
  if (Object.keys(patch).length === 0 && status === undefined) throw badRequest("Nothing to change.");

  let current = purchase;
  if (Object.keys(patch).length > 0) {
    const { data, error: updateError } = await admin.from("purchases").update(patch).eq("id", id).select("*").single();
    if (updateError || !data) throw dbError(updateError, "Updating the purchase");
    current = data;
  }
  if (status !== undefined) current = await changePurchaseStatus(admin, current, status, ctx.userId);
  return ok(current);
});
