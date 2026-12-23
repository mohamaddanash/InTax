"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createUserClient } from "@/lib/supabase/server";
import {
  authErrorMessage,
  checkEmail,
  checkLocale,
  checkNewPassword,
  password,
  text,
  type FormState,
} from "./form";
import { safeNext, SIGNED_IN_HOME } from "./paths";

/** The site's own address, for the links in sign-up and reset emails. */
async function siteOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin && /^https?:\/\//.test(origin)) return origin.replace(/\/$/, "");
  const fromEnv = process.env.NEXT_PUBLIC_APP_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  return host ? `${proto}://${host}` : "http://localhost:3000";
}

const UNAVAILABLE = "InTax can't reach its sign-in service right now. Please try again in a few minutes.";

/**
 * The Supabase client for an auth action, or null when it can't be made (for
 * example a missing environment variable). Returning null lets the form show a
 * message instead of crashing the whole page.
 */
async function authClient() {
  try {
    return (await createUserClient()).client;
  } catch (err) {
    console.error("[auth] Supabase client unavailable:", err instanceof Error ? err.message : err);
    return null;
  }
}

function confirmUrl(origin: string, next: string): string {
  return `${origin}/auth/confirm?next=${encodeURIComponent(next)}`;
}

export async function signIn(_prev: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email").toLowerCase();
  const pass = password(form, "password");
  const next = safeNext(text(form, "next"));
  const values = { email };

  const emailError = checkEmail(email);
  if (emailError || !pass) {
    return { values, fields: { email: emailError, password: pass ? undefined : "Enter your password." } };
  }

  const client = await authClient();
  if (!client) return { values, error: UNAVAILABLE };
  const { error } = await client.auth.signInWithPassword({ email, password: pass });
  if (error) return { values, error: authErrorMessage(error) };

  redirect(next);
}

export async function signUp(_prev: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "name");
  const email = text(form, "email").toLowerCase();
  const pass = password(form, "password");
  const locale = checkLocale(text(form, "locale"));
  const values = { name, email, locale };

  const fields = {
    name: !name ? "Enter your name." : name.length > 120 ? "Use 120 characters or fewer." : undefined,
    email: checkEmail(email),
    password: checkNewPassword(pass),
  };
  if (fields.name || fields.email || fields.password) return { values, fields };

  const client = await authClient();
  if (!client) return { values, error: UNAVAILABLE };
  const { data, error } = await client.auth.signUp({
    email,
    password: pass,
    options: {
      // The sign-up trigger copies name and locale into public.users.
      data: { name, locale },
      emailRedirectTo: confirmUrl(await siteOrigin(), SIGNED_IN_HOME),
    },
  });
  if (error) return { values, error: authErrorMessage(error) };

  // Email confirmation is off: the account is ready and signed in.
  if (data.session) redirect(SIGNED_IN_HOME);

  // Email confirmation is on. Supabase answers the same way for an email that
  // already has an account, so the message doesn't reveal which emails exist.
  return {
    done: `We sent a confirmation link to ${email}. Open it to finish creating your account. If it doesn't arrive in a few minutes, check your spam folder.`,
  };
}

export async function requestPasswordReset(_prev: FormState, form: FormData): Promise<FormState> {
  const email = text(form, "email").toLowerCase();
  const emailError = checkEmail(email);
  if (emailError) return { values: { email }, fields: { email: emailError } };

  const client = await authClient();
  if (!client) return { values: { email }, error: UNAVAILABLE };
  const { error } = await client.auth.resetPasswordForEmail(email, {
    redirectTo: confirmUrl(await siteOrigin(), "/reset-password"),
  });
  // Only rate limits are worth showing; anything else would reveal whether the email has an account.
  if (error && (error.status === 429 || error.code?.startsWith("over_"))) {
    return { values: { email }, error: authErrorMessage(error) };
  }
  if (error) console.error("[auth] password reset email failed", error.code, error.message);

  return {
    done: `If ${email} has an InTax account, a link to choose a new password is on its way. The link works once and expires after a while.`,
  };
}

export async function updatePassword(_prev: FormState, form: FormData): Promise<FormState> {
  const pass = password(form, "password");
  const confirm = password(form, "confirm");
  const passwordError = checkNewPassword(pass, confirm);
  if (passwordError) return { fields: { password: passwordError } };

  const client = await authClient();
  if (!client) return { error: UNAVAILABLE };
  const { data: userData } = await client.auth.getUser();
  if (!userData.user) {
    return { error: "Your reset link has expired. Ask for a new one from the sign-in page." };
  }

  const { error } = await client.auth.updateUser({ password: pass });
  if (error) return { error: authErrorMessage(error) };
  return { done: "Your password is changed." };
}

export async function signOut(): Promise<void> {
  const client = await authClient();
  await client?.auth.signOut();
  redirect("/login");
}
