import { describe, expect, it } from "vitest";
import { EnvError, parseEnv, publicEnvSchema, serverEnvSchema } from "./schema";

describe("parseEnv", () => {
  it("returns parsed values when all keys are valid", () => {
    const env = parseEnv(publicEnvSchema, {
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    });
    expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://example.supabase.co");
  });

  it("names every invalid key without leaking values", () => {
    try {
      parseEnv(publicEnvSchema, { NEXT_PUBLIC_SUPABASE_URL: "not-a-url" });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(EnvError);
      expect((error as EnvError).invalidKeys.sort()).toEqual([
        "NEXT_PUBLIC_SUPABASE_ANON_KEY",
        "NEXT_PUBLIC_SUPABASE_URL",
      ]);
      expect((error as EnvError).message).not.toContain("not-a-url");
    }
  });

  it("defaults the embedding model", () => {
    const env = parseEnv(serverEnvSchema, {
      SUPABASE_SERVICE_ROLE_KEY: "service",
      OPENAI_API_KEY: "key",
      OPENAI_CHAT_MODEL: "model",
      CRON_SECRET: "0123456789abcdef",
    });
    expect(env.OPENAI_EMBEDDING_MODEL).toBe("text-embedding-3-small");
    expect(env.DEMO_ARRIVALS).toBe(false);
  });

  it("turns demo arrivals on only for the exact value true", () => {
    const base = { SUPABASE_SERVICE_ROLE_KEY: "service", OPENAI_API_KEY: "key", OPENAI_CHAT_MODEL: "model", CRON_SECRET: "0123456789abcdef" };
    expect(parseEnv(serverEnvSchema, { ...base, DEMO_ARRIVALS: "true" }).DEMO_ARRIVALS).toBe(true);
    expect(() => parseEnv(serverEnvSchema, { ...base, DEMO_ARRIVALS: "yes" })).toThrow(EnvError);
  });
});
