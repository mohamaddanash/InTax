import { requireUser } from "@/lib/api/context";
import { dbError, handler, ok, readBody } from "@/lib/api/http";
import { badRequest, conflict, forbidden, notFound, str } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { allocate, getBalance } from "@/lib/tokens/wallet";

/**
 * POST /api/invitations/accept { token }
 * Joins the firm that invited the caller's email. The name is tagged with the
 * firm automatically, e.g. "Ali (X for audits)". Any tokens the owner set aside
 * move from the firm to the new employee.
 */
export const POST = handler(async (req) => {
  const ctx = await requireUser();
  const token = str(await readBody(req), "token", { max: 200 });
  const admin = createAdminClient();

  const { data: inv, error } = await admin
    .from("invitations")
    .select("id, firm_id, email, status, expires_at, allocated_tokens, invited_by")
    .eq("token", token)
    .maybeSingle();
  if (error) throw dbError(error, "Loading the invitation");
  if (!inv) throw notFound("This invitation link isn't valid.");
  if (inv.status !== "pending") throw badRequest(`This invitation is ${inv.status}.`);
  if (Date.parse(inv.expires_at) <= Date.now()) {
    await admin.from("invitations").update({ status: "expired" }).eq("id", inv.id);
    throw badRequest("This invitation has expired. Ask the firm for a new one.");
  }
  if (inv.email.toLowerCase() !== ctx.email) {
    throw forbidden("This invitation was sent to a different email. Sign in with that email to accept it.");
  }
  if (ctx.profile.firm_id === inv.firm_id) throw conflict("You're already in this firm.");
  if (ctx.profile.firm_id) throw conflict("You already belong to another firm. Leave it first.");

  // Claim the invitation first so the same link can't be used twice.
  const { data: claimed, error: claimError } = await admin
    .from("invitations")
    .update({ status: "accepted", accepted_user_id: ctx.userId })
    .eq("id", inv.id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();
  if (claimError) throw dbError(claimError, "Accepting the invitation");
  if (!claimed) throw conflict("This invitation was just used.");

  const { error: userError } = await admin
    .from("users")
    .update({ firm_id: inv.firm_id, firm_role: "employee", role: "firm" })
    .eq("id", ctx.userId);
  if (userError) {
    await admin.from("invitations").update({ status: "pending", accepted_user_id: null }).eq("id", inv.id);
    throw dbError(userError, "Joining the firm");
  }

  let allocatedTokens = 0;
  let allocationNote: string | null = null;
  if (inv.allocated_tokens > 0) {
    const firmBalance = await getBalance(admin, { firmId: inv.firm_id });
    if (firmBalance >= inv.allocated_tokens) {
      await allocate(admin, {
        firmId: inv.firm_id,
        userId: ctx.userId,
        tokens: inv.allocated_tokens,
        createdBy: inv.invited_by ?? ctx.userId,
        note: "Set aside in the invitation",
      });
      allocatedTokens = inv.allocated_tokens;
    } else {
      allocationNote = "The firm didn't have enough tokens for the amount in the invitation; the owner can add them later.";
    }
  }

  const [{ data: firm }, { data: profile }] = await Promise.all([
    admin.from("firms").select("id, name").eq("id", inv.firm_id).single(),
    admin.from("users").select("id, name, display_name, firm_id, firm_role, role").eq("id", ctx.userId).single(),
  ]);
  return ok({ firm, profile, allocatedTokens, note: allocationNote });
});
