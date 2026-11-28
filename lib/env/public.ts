import { parseEnv, publicEnvSchema, type PublicEnv } from "./schema";

/**
 * Returns validated public env vars. Each key is referenced explicitly so
 * Next.js can inline it into the client bundle.
 */
export function getPublicEnv(): PublicEnv {
  return parseEnv(publicEnvSchema, {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}
