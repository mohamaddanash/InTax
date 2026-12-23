import type { AdminClient } from "@/lib/supabase/admin";
import type { TablesInsert } from "@/lib/database.types";
import { dbError } from "@/lib/api/http";
import { badRequest, paymentRequired } from "@/lib/api/validation";

/** A token wallet: one user's, or one firm's. */
export type Wallet = { userId: string } | { firmId: string };

const PAGE = 1000;

/** Current balance (sum of the ledger). Unused tokens never expire. */
export async function getBalance(admin: AdminClient, wallet: Wallet): Promise<number> {
  const query = admin.from("token_balances").select("balance");
  const { data, error } =
    "userId" in wallet
      ? await query.eq("user_id", wallet.userId).is("firm_id", null).maybeSingle()
      : await query.eq("firm_id", wallet.firmId).is("user_id", null).maybeSingle();
  if (error) throw dbError(error, "Reading the token balance");
  return Number(data?.balance ?? 0);
}

/** Balances for many users at once, keyed by user id. */
export async function getUserBalances(admin: AdminClient, userIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (userIds.length === 0) return out;
  const { data, error } = await admin
    .from("token_balances")
    .select("user_id, balance")
    .in("user_id", userIds)
    .is("firm_id", null);
  if (error) throw dbError(error, "Reading token balances");
  for (const row of data ?? []) if (row.user_id) out.set(row.user_id, Number(row.balance ?? 0));
  return out;
}

/** Tokens used (input + output) since `sinceIso`. Pages through rows, so no row cap applies. */
export async function usageSince(admin: AdminClient, wallet: Wallet, sinceIso: string): Promise<number> {
  let total = 0;
  for (let from = 0; ; from += PAGE) {
    const base = admin
      .from("usage_events")
      .select("input_tokens, output_tokens")
      .gte("created_at", sinceIso)
      .order("id")
      .range(from, from + PAGE - 1);
    const { data, error } =
      "userId" in wallet ? await base.eq("user_id", wallet.userId) : await base.eq("firm_id", wallet.firmId);
    if (error) throw dbError(error, "Reading usage");
    for (const row of data ?? []) total += (row.input_tokens ?? 0) + (row.output_tokens ?? 0);
    if (!data || data.length < PAGE) break;
  }
  return total;
}

export async function addLedgerEntries(admin: AdminClient, entries: TablesInsert<"token_ledger">[]) {
  const rows = entries.filter((e) => e.delta !== 0);
  if (rows.length === 0) return [];
  const { data, error } = await admin.from("token_ledger").insert(rows).select("*");
  if (error) throw dbError(error, "Writing the token ledger");
  return data ?? [];
}

export type UsageRecord = {
  userId: string;
  firmId: string | null;
  messageId: string | null;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd?: number | null;
  /** When false (testers), usage is logged but no tokens are taken. */
  debit: boolean;
};

/** Logs a usage event and takes the tokens from the user's wallet. */
export async function recordUsage(admin: AdminClient, u: UsageRecord) {
  const { data: event, error } = await admin
    .from("usage_events")
    .insert({
      user_id: u.userId,
      firm_id: u.firmId,
      message_id: u.messageId,
      model: u.model,
      input_tokens: u.inputTokens,
      output_tokens: u.outputTokens,
      cost_usd: u.costUsd ?? null,
    })
    .select("id")
    .single();
  if (error || !event) throw dbError(error, "Logging usage");

  const cost = u.inputTokens + u.outputTokens;
  if (u.debit && cost > 0) {
    await addLedgerEntries(admin, [
      { user_id: u.userId, delta: -cost, reason: "usage", usage_event_id: event.id },
    ]);
  }
  return { usageEventId: event.id, tokens: cost };
}

/**
 * Moves tokens between a firm and one of its members.
 * Positive `tokens` gives the member tokens from the firm; negative takes them back.
 * Both ledger rows go in one insert, so they succeed or fail together.
 */
export async function allocate(
  admin: AdminClient,
  args: { firmId: string; userId: string; tokens: number; createdBy: string; note?: string | null },
) {
  const { firmId, userId, tokens, createdBy } = args;
  if (!Number.isInteger(tokens) || tokens === 0) throw badRequest("tokens must be a non-zero whole number.");

  if (tokens > 0) {
    const firmBalance = await getBalance(admin, { firmId });
    if (firmBalance < tokens) {
      throw paymentRequired("The firm doesn't have enough tokens for this.", { firmBalance, requested: tokens });
    }
  } else {
    const userBalance = await getBalance(admin, { userId });
    if (userBalance < -tokens) {
      throw badRequest("This member doesn't have that many tokens to take back.", {
        memberBalance: userBalance,
        requested: -tokens,
      });
    }
  }

  const note = args.note ?? null;
  const n = Math.abs(tokens);
  const firmSide = { user_id: null, firm_id: firmId };
  const userSide = { user_id: userId, firm_id: null };
  const giver = tokens > 0 ? firmSide : userSide;
  const taker = tokens > 0 ? userSide : firmSide;
  await addLedgerEntries(admin, [
    { ...giver, delta: -n, reason: "allocation_out", created_by: createdBy, note },
    { ...taker, delta: n, reason: "allocation_in", created_by: createdBy, note },
  ]);

  return {
    firmBalance: await getBalance(admin, { firmId }),
    memberBalance: await getBalance(admin, { userId }),
  };
}
