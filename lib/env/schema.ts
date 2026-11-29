import { z } from "zod";

/** Variables that are safe to expose to the browser (inlined at build time). */
export const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

/** Secrets and server configuration. Never import these into client code. */
export const serverEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_CHAT_MODEL: z.string().min(1),
  OPENAI_EMBEDDING_MODEL: z.string().min(1).default("text-embedding-3-small"),
  CRON_SECRET: z.string().min(16),
  /** Shows the "Demo arrivals" panel on Inventory. Off unless set to "true", because those vehicles are invented. */
  DEMO_ARRIVALS: z.enum(["true", "false"]).default("false").transform((value) => value === "true"),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

/** Error raised when required environment variables are missing or invalid. Lists names only, never values. */
export class EnvError extends Error {
  constructor(public readonly invalidKeys: string[]) {
    super(`Missing or invalid environment variables: ${invalidKeys.join(", ")}`);
    this.name = "EnvError";
  }
}

/** Parses `source` with `schema`, throwing an EnvError that names the offending keys. */
export function parseEnv<T extends z.ZodType>(schema: T, source: Record<string, string | undefined>): z.infer<T> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const keys = [...new Set(result.error.issues.map((issue) => String(issue.path[0])))];
    throw new EnvError(keys);
  }
  return result.data;
}
