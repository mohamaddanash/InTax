import type { EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext } from "@/lib/auth/paths";
import { createUserClient } from "@/lib/supabase/server";

const OTP_TYPES: EmailOtpType[] = ["signup", "invite", "magiclink", "recovery", "email_change", "email"];

/**
 * GET /auth/confirm — where the links in Supabase's sign-up and password reset
 * emails land. Handles both link styles: `?code=` (PKCE, the default with
 * @supabase/ssr) and `?token_hash=&type=` (custom email templates).
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = safeNext(params.get("next"));

  // Supabase puts the reason in the query when a link is expired or already used.
  if (params.get("error") || params.get("error_code")) {
    redirect(`/login?error=${params.get("error_code") === "otp_expired" ? "link_expired" : "link_invalid"}`);
  }

  const { client } = await createUserClient();
  const code = params.get("code");
  const tokenHash = params.get("token_hash");
  const type = params.get("type") as EmailOtpType | null;

  let ok = false;
  if (code) {
    const { error } = await client.auth.exchangeCodeForSession(code);
    ok = !error;
    if (error) console.error("[auth] code exchange failed", error.code, error.message);
  } else if (tokenHash && type && OTP_TYPES.includes(type)) {
    const { error } = await client.auth.verifyOtp({ type, token_hash: tokenHash });
    ok = !error;
    if (error) console.error("[auth] link verification failed", error.code, error.message);
  }

  if (!ok) redirect("/login?error=link_invalid");
  redirect(type === "recovery" ? "/reset-password" : next);
}
