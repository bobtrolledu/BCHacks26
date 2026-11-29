import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getPublicEnv } from "@/lib/env/public";
import type { Database } from "@/types/database";
import { createAdminClient } from "./admin";

/**
 * Returns a Supabase client signed in as the given staff member, for scheduled
 * jobs that have no browser session. Work done through it is still limited by
 * RLS to that user's dealership, so a background job can never cross tenants.
 * Only call this from trusted server code such as the cron route.
 */
export async function createClientForUser(email: string): Promise<SupabaseClient<Database>> {
  const admin = createAdminClient();
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (link.error) throw new Error(`Could not start a session for scheduled work: ${link.error.message}`);

  const env = getPublicEnv();
  const client = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const session = await client.auth.verifyOtp({ token_hash: link.data.properties.hashed_token, type: "magiclink" });
  if (session.error) throw new Error(`Could not start a session for scheduled work: ${session.error.message}`);
  return client;
}
