import { createAdminClient } from "@/lib/supabase/admin";
import { createUserClient, type UserClient } from "@/lib/supabase/server";
import type { Tables } from "@/lib/database.types";
import { forbidden, unauthorized } from "./validation";
import { staffRoleCovers, type StaffRole } from "./roles";

export type Profile = Tables<"users">;

export type RequestContext = {
  /** Acts as the user; RLS applies. */
  db: UserClient;
  userId: string;
  email: string;
  profile: Profile;
  staffRole: StaffRole | null;
  isAdmin: boolean;
};

/**
 * Authenticates the request and loads the user's profile and staff role.
 * Throws 401 when signed out and 403 when the account is blocked.
 */
export async function requireUser(): Promise<RequestContext> {
  const { client, accessToken } = await createUserClient();
  const { data, error } = accessToken
    ? await client.auth.getUser(accessToken)
    : await client.auth.getUser();
  if (error || !data.user) throw unauthorized();
  const user = data.user;

  const bannedUntil = (user as { banned_until?: string | null }).banned_until;
  if (bannedUntil && Date.parse(bannedUntil) > Date.now()) {
    throw forbidden("This account is blocked. Contact support.");
  }

  const [{ data: profile, error: profileError }, { data: staff, error: staffError }] = await Promise.all([
    client.from("users").select("*").eq("id", user.id).maybeSingle(),
    client.from("staff").select("staff_role").eq("user_id", user.id).maybeSingle(),
  ]);
  // A failed read is not a missing row: don't "recover" over a real profile (that would reset its role).
  if (profileError || staffError) {
    console.error("[api] profile read failed", profileError?.code ?? staffError?.code, profileError?.message ?? staffError?.message);
    throw unauthorized("Your profile could not be loaded.");
  }

  let row = profile;
  if (!row) {
    // The sign-up trigger normally creates this row; recover if it didn't.
    // ignoreDuplicates leaves an existing row (and its role) untouched.
    const admin = createAdminClient();
    const name = (user.user_metadata?.name as string | undefined) || (user.email ?? "user").split("@")[0];
    const { error: insertError } = await admin
      .from("users")
      .upsert(
        { id: user.id, email: user.email ?? `${user.id}@unknown.invalid`, name, role: "tester" },
        { onConflict: "id", ignoreDuplicates: true },
      );
    const { data: loaded, error: loadError } = insertError
      ? { data: null, error: insertError }
      : await admin.from("users").select("*").eq("id", user.id).single();
    if (loadError || !loaded) throw unauthorized("Your profile could not be loaded.");
    row = loaded;
  }

  const staffRole = (staff?.staff_role ?? null) as StaffRole | null;
  return {
    db: client,
    userId: user.id,
    email: (user.email ?? row.email).toLowerCase(),
    profile: row,
    staffRole,
    isAdmin: staffRole === "admin",
  };
}

/** Requires one of the given staff roles. Admins always pass. */
export async function requireStaff(...roles: StaffRole[]): Promise<RequestContext> {
  const ctx = await requireUser();
  if (!staffRoleCovers(ctx.staffRole, roles)) throw forbidden("This needs a staff role you don't have.");
  return ctx;
}

export async function requireAdmin(): Promise<RequestContext> {
  return requireStaff("admin");
}

/** Requires that the caller owns a firm, and returns it. */
export async function requireFirmOwner(): Promise<RequestContext & { firmId: string }> {
  const ctx = await requireUser();
  const firmId = ctx.profile.firm_id;
  if (!firmId || ctx.profile.firm_role !== "owner") throw forbidden("Only the firm's owner can do this.");
  return { ...ctx, firmId };
}
