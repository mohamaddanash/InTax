import { requireAdmin, type RequestContext } from "@/lib/api/context";
import { dbError, handler, noContent, ok, readBody, type Params } from "@/lib/api/http";
import { STAFF_ROLES } from "@/lib/api/roles";
import { assertUuid, badRequest, notFound, oneOf } from "@/lib/api/validation";

type Ctx = Params<{ userId: string }>;

async function assertNotLastAdmin(ctx: RequestContext, userId: string) {
  const { data: row } = await ctx.db.from("staff").select("staff_role").eq("user_id", userId).maybeSingle();
  if (!row) throw notFound("This person isn't staff.");
  if (row.staff_role !== "admin") return;
  const { count } = await ctx.db
    .from("staff")
    .select("user_id", { count: "exact", head: true })
    .eq("staff_role", "admin");
  if ((count ?? 0) <= 1) throw badRequest("You can't remove the last admin.");
}

/** PATCH /api/admin/staff/:userId { staffRole } — admin only. */
export const PATCH = handler(async (req, { params }: Ctx) => {
  const ctx = await requireAdmin();
  const userId = assertUuid((await params).userId, "userId");
  const staffRole = oneOf(await readBody(req), "staffRole", STAFF_ROLES);
  if (staffRole !== "admin") await assertNotLastAdmin(ctx, userId);
  const { data, error } = await ctx.db
    .from("staff")
    .update({ staff_role: staffRole })
    .eq("user_id", userId)
    .select("user_id, staff_role, created_at")
    .maybeSingle();
  if (error) throw dbError(error, "Changing the staff role");
  if (!data) throw notFound("This person isn't staff.");
  return ok(data);
});

/** DELETE /api/admin/staff/:userId — admin only: removes the staff role (the account stays). */
export const DELETE = handler(async (_req, { params }: Ctx) => {
  const ctx = await requireAdmin();
  const userId = assertUuid((await params).userId, "userId");
  await assertNotLastAdmin(ctx, userId);
  const { error } = await ctx.db.from("staff").delete().eq("user_id", userId);
  if (error) throw dbError(error, "Removing the staff member");
  return noContent();
});
