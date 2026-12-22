import { requireFirmOwner } from "@/lib/api/context";
import { created, dbError, handler, ok, readBody } from "@/lib/api/http";
import { conflict, email, escapeLike, optInt } from "@/lib/api/validation";
import { appUrl } from "@/lib/firms";
import { createAdminClient } from "@/lib/supabase/admin";

/** GET /api/firm/invitations — owner only. Pending ones past their date show as expired. */
export const GET = handler(async () => {
  const ctx = await requireFirmOwner();
  const { data, error } = await ctx.db
    .from("invitations")
    .select("id, email, allocated_tokens, status, expires_at, created_at, accepted_user_id")
    .eq("firm_id", ctx.firmId)
    .order("created_at", { ascending: false });
  if (error) throw dbError(error, "Listing invitations");
  const now = Date.now();
  return ok({
    items: (data ?? []).map((i) => ({
      ...i,
      status: i.status === "pending" && Date.parse(i.expires_at) <= now ? "expired" : i.status,
    })),
  });
});

/**
 * POST /api/firm/invitations { email, allocatedTokens? }
 * Owner only. Returns an invite link to share; the person signs up with that email
 * and opens it. allocatedTokens are moved from the firm's balance when they accept.
 */
export const POST = handler(async (req) => {
  const ctx = await requireFirmOwner();
  const body = await readBody(req);
  const inviteEmail = email(body);
  const allocatedTokens = optInt(body, "allocatedTokens", { min: 0, max: 1_000_000_000 }) ?? 0;

  const admin = createAdminClient();
  const { data: existingUser } = await admin
    .from("users")
    .select("id, firm_id")
    .ilike("email", escapeLike(inviteEmail))
    .maybeSingle();
  if (existingUser?.firm_id === ctx.firmId) throw conflict("This person is already in your firm.");
  if (existingUser?.firm_id) throw conflict("This person already belongs to another firm.");

  const { data: pending } = await ctx.db
    .from("invitations")
    .select("id")
    .eq("firm_id", ctx.firmId)
    .ilike("email", escapeLike(inviteEmail))
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .limit(1);
  if (pending && pending.length > 0) throw conflict("There's already a pending invitation for this email.");

  const { data, error } = await ctx.db
    .from("invitations")
    .insert({ firm_id: ctx.firmId, email: inviteEmail, invited_by: ctx.userId, allocated_tokens: allocatedTokens })
    .select("id, email, allocated_tokens, status, expires_at, created_at, token")
    .single();
  if (error || !data) throw dbError(error, "Creating the invitation");

  const { token, ...invitation } = data;
  return created({ ...invitation, acceptUrl: `${appUrl()}/invite/${token}`, token });
});
