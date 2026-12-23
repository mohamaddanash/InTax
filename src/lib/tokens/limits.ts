// Pure rules for whether a question may be answered. No runtime imports.

/** First instant of the calendar month (UTC) that `now` falls in, as ISO text. */
export function monthStartIso(now: Date): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

export type LimitInput = {
  /** Tokens left in the wallet that pays (ledger sum). */
  balance: number;
  /** Expected cost of this answer. */
  estimate: number;
  /** Testers chat for free while there is nothing to buy yet. */
  freeUsage: boolean;
  /** Tokens this user used since the month started, and their cap (null = none). */
  userMonthlyUsed: number;
  userMonthlyLimit: number | null;
  /** Same for the user's firm, when they belong to one. */
  firmMonthlyUsed: number;
  firmMonthlyLimit: number | null;
};

export type LimitResult =
  | { ok: true }
  | {
      ok: false;
      reason: "insufficient_balance" | "user_monthly_limit" | "firm_monthly_limit";
      message: string;
    };

export function checkLimits(i: LimitInput): LimitResult {
  if (i.userMonthlyLimit !== null && i.userMonthlyUsed + i.estimate > i.userMonthlyLimit) {
    return {
      ok: false,
      reason: "user_monthly_limit",
      message: "You have reached your monthly token limit.",
    };
  }
  if (i.firmMonthlyLimit !== null && i.firmMonthlyUsed + i.estimate > i.firmMonthlyLimit) {
    return {
      ok: false,
      reason: "firm_monthly_limit",
      message: "Your firm has reached its monthly token limit.",
    };
  }
  if (!i.freeUsage && i.balance < i.estimate) {
    return {
      ok: false,
      reason: "insufficient_balance",
      message: "You don't have enough tokens left. Buy a package or ask your firm for more.",
    };
  }
  return { ok: true };
}

/** Tokens a finished answer costs. */
export function answerCost(inputTokens: number, outputTokens: number): number {
  return Math.max(0, Math.round(inputTokens)) + Math.max(0, Math.round(outputTokens));
}

/** Makes a conversation title from the first question. */
export function titleFromQuestion(question: string, max = 60): string {
  const oneLine = question.replace(/\s+/g, " ").trim();
  if (oneLine.length === 0) return "New conversation";
  if (oneLine.length <= max) return oneLine;
  const cut = oneLine.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return `${(lastSpace > max * 0.5 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}
