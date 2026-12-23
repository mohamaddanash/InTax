// Pure: maps API errors to the messages the screens show. No runtime imports,
// so it can be unit-tested with `node --test`.

export type ClientError = { status: number; code: string; message: string; details?: Record<string, unknown> };

export type ErrorKey =
  | "error.network"
  | "error.session"
  | "error.writeOff"
  | "error.insufficient_balance"
  | "error.user_monthly_limit"
  | "error.firm_monthly_limit"
  | "error.generic";

const LIMIT_REASONS = ["insufficient_balance", "user_monthly_limit", "firm_monthly_limit"] as const;

/**
 * True when the database refused a write because the app's role lacks the grant
 * (Postgres 42501, which the API turns into `403 forbidden "...: not allowed."`).
 */
export function isWriteRefused(err: ClientError): boolean {
  return err.status === 403 && err.code === "forbidden" && /: not allowed\.$/.test(err.message);
}

/** The out-of-tokens or monthly-cap reason on a 402 from /api/chat, if any. */
export function limitReason(err: ClientError): (typeof LIMIT_REASONS)[number] | null {
  if (err.status !== 402) return null;
  const reason = err.details?.reason;
  return (LIMIT_REASONS as readonly unknown[]).includes(reason) ? (reason as (typeof LIMIT_REASONS)[number]) : null;
}

/** A translated message for the errors the screens know about, or null to show the server's own wording. */
export function errorKey(err: ClientError): ErrorKey | null {
  if (err.status === 0 && err.code === "network") return "error.network";
  if (err.status === 401) return "error.session";
  if (isWriteRefused(err)) return "error.writeOff";
  const reason = limitReason(err);
  if (reason) return `error.${reason}` as ErrorKey;
  if (err.status >= 500) return "error.generic";
  return null;
}

export function describeError(err: ClientError, t: (key: ErrorKey) => string): string {
  const key = errorKey(err);
  return key ? t(key) : err.message || t("error.generic");
}
