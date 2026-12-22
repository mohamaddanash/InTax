import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import type { Database } from "@/lib/database.types";
import { supabasePublicKey, supabaseUrl } from "./env";

/**
 * A Supabase client that acts as the signed-in user, so RLS applies.
 * Works with the browser's auth cookies, or with `Authorization: Bearer <access token>`
 * for scripts and mobile clients.
 */
export async function createUserClient() {
  const headerList = await headers();
  const auth = headerList.get("authorization");
  const bearer = auth && /^bearer\s+/i.test(auth) ? auth.replace(/^bearer\s+/i, "").trim() : null;

  if (bearer) {
    const client = createServerClient<Database>(supabaseUrl(), supabasePublicKey(), {
      cookies: {
        getAll() {
          return [];
        },
        setAll() {},
      },
      global: { headers: { Authorization: `Bearer ${bearer}` } },
    });
    return { client, accessToken: bearer };
  }

  const cookieStore = await cookies();
  const client = createServerClient<Database>(supabaseUrl(), supabasePublicKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Called from a place that can't set cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
  return { client, accessToken: null as string | null };
}

export type UserClient = Awaited<ReturnType<typeof createUserClient>>["client"];
