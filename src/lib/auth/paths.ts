// Pure helpers for the auth screens (no Next.js or Supabase imports, so tests can load them).

export const SIGNED_IN_HOME = "/dashboard";

/** Pages that only make sense when signed out. Signed-in visitors go to SIGNED_IN_HOME. */
export const SIGNED_OUT_ONLY = ["/login", "/signup", "/forgot-password"] as const;

/** Pages that need a session. Signed-out visitors go to /login?next=... */
export const SIGNED_IN_ONLY = [
  "/dashboard",
  "/files",
  "/tokens",
  "/firm",
  "/account",
  "/admin",
  "/invite",
  "/reset-password",
] as const;

function matches(pathname: string, list: readonly string[]): boolean {
  return list.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function isSignedOutOnly(pathname: string): boolean {
  return matches(pathname, SIGNED_OUT_ONLY);
}

export function isSignedInOnly(pathname: string): boolean {
  return matches(pathname, SIGNED_IN_ONLY);
}

/**
 * Where to go after signing in. Only same-site paths are allowed, so a link
 * like /login?next=https://evil.example can't send people elsewhere.
 */
export function safeNext(next: unknown, fallback: string = SIGNED_IN_HOME): string {
  if (typeof next !== "string") return fallback;
  const value = next.trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  if (/[\u0000-\u001f]/.test(value)) return fallback;
  // Don't loop back into the signed-out pages or the auth callback.
  const path = value.split(/[?#]/)[0];
  if (isSignedOutOnly(path) || path.startsWith("/auth/")) return fallback;
  return value;
}
