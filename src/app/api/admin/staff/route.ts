import { requireAdmin } from "@/lib/api/context";
import { created, dbError, handler, ok, readBody } from "@/lib/api/http";
import { STAFF_ROLES } from "@/lib/api/roles";
import { badRequest, conflict, escapeLike, notFound, oneOf, optStr, optUuid } from "@/lib/api/validation";
import { createAdminClient } from "@/lib/supabase/admin";

/** GET /api/admin/staff — admin only: every staff member with their role. */
export const GET = handler(async () => {
  const ctx = await requireAdmin();
  const { data: staff, error } = await ctx.db.from("staff").select("user_id, staff_role, created_at").order("created_at");
  if (error) throw dbError(error, "Listing staff");
  const ids = (staff ?? []).map((s) => s.user_id);
  const { data: users } = ids.length
    ? await ctx.db.from("users").select("id, name, email").in("id", ids)
    : { data: [] as { id: string; name: string; email: string }[] };
  const byId = new Map((users ?? []).map((u) => [u.id, u] as const));
  return ok({
    items: (staff ?? []).map((s) => ({
      ...s,
      name: byId.get(s.user_id)?.name ?? null,
      email: byId.get(s.user_id)?.email ?? null,
    })),
  });
});

/**
 * POST /api/admin/staff { email | userId, staffRole } — admin only.
 * The person must have signed up first. Roles: admin, sales, data, analytics.
 */
export const POST = handler(async (req) => {
  const ctx = await requireAdmin();
  const body = await readBody(req);
  const staffRole = oneOf(body, "staffRole", STAFF_ROLES);
  const userIdIn = optUuid(body, "userId");
  const emailIn = optStr(body, "email", { max: 320 })?.toLowerCase();
  if (!userIdIn && !emailIn) throw badRequest("Send email or userId.");

  const admin = createAdminClient();
  const lookup = admin.from("users").select("id, name, email");
  const { data: user, error } = userIdIn
    ? await lookup.eq("id", userIdIn).maybeSingle()
    : await lookup.ilike("email", escapeLike(emailIn as string)).maybeSingle();
  if (error) throw dbError(error, "Finding the user");
  if (!user) throw notFound("No account with that email yet. Ask them to sign up first.");

  const { data: existing } = await ctx.db.from("staff").select("user_id").eq("user_id", user.id).maybeSingle();
  if (existing) throw conflict("This person is already staff. Change their role with PATCH instead.");

  const { data, error: insertError } = await ctx.db
    .from("staff")
    .insert({ user_id: user.id, staff_role: staffRole })
    .select("user_id, staff_role, created_at")
    .single();
  if (insertError || !data) throw dbError(insertError, "Adding the staff member");
  return created({ ...data, name: user.name, email: user.email });
});
