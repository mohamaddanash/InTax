import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSignedInOnly, isSignedOutOnly, SIGNED_IN_HOME } from "@/lib/auth/paths";

/**
 * Keeps the Supabase auth cookies fresh on every request (Next.js 16 "proxy",
 * formerly middleware), and sends people to the right side of the sign-in
 * wall: signed-out visitors to /login, signed-in ones away from it.
 * Requests that send a Bearer token skip it. Pages still check the session
 * themselves; this only saves a round trip.
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || request.headers.get("authorization")) return response;

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });
  // Refreshes the session if needed.
  const { data } = await supabase.auth.getUser();
  const signedIn = Boolean(data.user);
  const { pathname, search } = request.nextUrl;

  if (!signedIn && isSignedInOnly(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(pathname + search)}`;
    return withCookies(NextResponse.redirect(url), response);
  }
  if (signedIn && isSignedOutOnly(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = SIGNED_IN_HOME;
    url.search = "";
    return withCookies(NextResponse.redirect(url), response);
  }
  return response;
}

/** Carries refreshed auth cookies over to a redirect. */
function withCookies(target: NextResponse, source: NextResponse): NextResponse {
  source.cookies.getAll().forEach((cookie) => target.cookies.set(cookie));
  return target;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
