// Pure validation and error wording for the auth forms. No runtime imports,
// so it can be unit-tested with `node --test`.

import type { Locale } from "../api/roles";

/** Same list as LOCALES in lib/api/roles (kept here so this file has no runtime imports). */
const LOCALE_VALUES: readonly Locale[] = ["ar", "en", "fr"];

export const MIN_PASSWORD_LENGTH = 8;

export type FormState = {
  /** Shown above the form. */
  error?: string;
  /** Shown instead of the form once it has done its job (for example "check your email"). */
  done?: string;
  /** Errors for single fields, keyed by input name. */
  fields?: Partial<Record<string, string>>;
  /** What the person typed, so a failed submit doesn't clear the form. Never includes passwords. */
  values?: Partial<Record<string, string>>;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function text(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

/** Passwords are not trimmed: spaces can be part of them. */
export function password(form: FormData, name: string): string {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

export function checkEmail(value: string): string | undefined {
  if (!value) return "Enter your email address.";
  if (value.length > 254 || !EMAIL_RE.test(value)) return "That doesn't look like an email address.";
  return undefined;
}

export function checkNewPassword(value: string, confirm?: string): string | undefined {
  if (value.length < MIN_PASSWORD_LENGTH) return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (value.length > 72) return "Use 72 characters or fewer.";
  if (confirm !== undefined && value !== confirm) return "The two passwords don't match.";
  return undefined;
}

export function checkLocale(value: string): Locale {
  return (LOCALE_VALUES as readonly string[]).includes(value) ? (value as Locale) : "ar";
}

/** Turns a Supabase auth error into a sentence a person can act on. */
export function authErrorMessage(error: { code?: string; message?: string; status?: number } | null | undefined): string {
  const code = error?.code ?? "";
  const message = (error?.message ?? "").toLowerCase();
  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "That email and password don't match. Check them and try again.";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Please confirm your email first. Open the link we sent you, then sign in.";
  }
  if (code === "user_already_exists" || code === "email_exists" || message.includes("already registered")) {
    return "An account with this email already exists. Sign in instead, or reset your password.";
  }
  if (code === "weak_password" || message.includes("password should")) {
    return "Choose a stronger password: longer, and not a common one.";
  }
  if (code === "same_password") return "Your new password must be different from the old one.";
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit" || error?.status === 429) {
    return "Too many tries in a short time. Wait a minute, then try again.";
  }
  if (code === "signup_disabled") return "New sign-ups are closed for now.";
  if (code === "user_banned") return "This account is blocked. Contact support.";
  return "Something went wrong. Please try again.";
}
