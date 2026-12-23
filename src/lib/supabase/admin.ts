import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/database.types";
import { supabaseServiceKey, supabaseUrl } from "./env";

function makeAdminClient() {
  return createClient<Database>(supabaseUrl(), supabaseServiceKey(), {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export type AdminClient = ReturnType<typeof makeAdminClient>;

let cached: AdminClient | null = null;

/**
 * Service-role client. It bypasses RLS, so call it only from route handlers,
 * after checking that the caller may do the thing. Never import it in client code.
 */
export function createAdminClient(): AdminClient {
  if (typeof window !== "undefined") throw new Error("The admin client is server-only.");
  if (!cached) cached = makeAdminClient();
  return cached;
}
