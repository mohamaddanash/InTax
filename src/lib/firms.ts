import type { AdminClient } from "@/lib/supabase/admin";
import { dbError } from "@/lib/api/http";
import { monthStartIso } from "@/lib/tokens/limits";
import { getUserBalances } from "@/lib/tokens/wallet";
import { groupUsage, usageRows } from "@/lib/usage";

/** A firm's members with their token balance and this month's usage. */
export async function listMembers(admin: AdminClient, firmId: string) {
  const { data: members, error } = await admin
    .from("users")
    .select("id, name, display_name, email, role, firm_role, monthly_token_limit, created_at")
    .eq("firm_id", firmId)
    .order("created_at", { ascending: true });
  if (error) throw dbError(error, "Listing firm members");

  const ids = (members ?? []).map((m) => m.id);
  const [balances, usage] = await Promise.all([
    getUserBalances(admin, ids),
    usageRows(admin, { fromIso: monthStartIso(new Date()), firmId }),
  ]);
  const byUser = groupUsage(usage.rows, (r) => r.user_id);

  return (members ?? []).map((m) => ({
    ...m,
    balance: balances.get(m.id) ?? 0,
    usedThisMonth: byUser.get(m.id)?.tokens ?? 0,
    answersThisMonth: byUser.get(m.id)?.answers ?? 0,
  }));
}

export function appUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
