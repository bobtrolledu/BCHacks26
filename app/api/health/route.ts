import { NextResponse } from "next/server";
import { EnvError, parseEnv, publicEnvSchema, serverEnvSchema } from "@/lib/env/schema";

type Check = { ok: true } | { ok: false; error: string };

function checkEnv(): Check {
  const missing: string[] = [];
  for (const schema of [publicEnvSchema, serverEnvSchema]) {
    try {
      parseEnv(schema, process.env);
    } catch (error) {
      if (error instanceof EnvError) missing.push(...error.invalidKeys);
      else throw error;
    }
  }
  return missing.length === 0 ? { ok: true } : { ok: false, error: `Missing or invalid: ${missing.join(", ")}` };
}

/** Calls the Supabase Auth health endpoint to prove the URL and anon key work. */
async function checkSupabase(): Promise<Check> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return { ok: false, error: "Supabase env vars not set" };

  try {
    const response = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey: anonKey },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    return response.ok ? { ok: true } : { ok: false, error: `Supabase responded ${response.status}` };
  } catch {
    return { ok: false, error: "Supabase unreachable" };
  }
}

/** Reports whether configuration and the Supabase connection are healthy. Never returns secret values. */
export async function GET() {
  const [env, supabase] = await Promise.all([checkEnv(), checkSupabase()]);
  const ok = env.ok && supabase.ok;
  return NextResponse.json({ ok, checks: { env, supabase } }, { status: ok ? 200 : 503 });
}
