import "server-only";
import { createClient } from "@/lib/supabase/server";
import { embedTexts } from "@/lib/ai/openai";

type ShopperSession = {
  db: Awaited<ReturnType<typeof createClient>>;
  ownerId: string;
};

/** Creates or resumes the private Supabase identity used for anonymous shopping. */
export function getShopperSession(): Promise<ShopperSession>;
export function getShopperSession(createIfMissing: false): Promise<ShopperSession | null>;
export async function getShopperSession(createIfMissing = true): Promise<ShopperSession | null> {
  const db = await createClient();
  const { data, error } = await db.auth.getClaims();
  if (error) throw new Error(`Could not read shopper session: ${error.message}`);
  const ownerId = data?.claims.sub;
  if (ownerId) return { db, ownerId };
  if (!createIfMissing) return null;

  const { data: session, error: signInError } = await db.auth.signInAnonymously();
  if (signInError) {
    throw new Error("Anonymous shopper sessions are unavailable. Enable anonymous sign-ins in Supabase Auth settings.");
  }
  if (!session.user) throw new Error("Supabase did not create an anonymous shopper session.");
  return { db, ownerId: session.user.id };
}

/** Embeds a shopper's trusted profile for vehicle matching. */
export async function embedShopperProfile(text: string): Promise<number[]> {
  const [vector] = await embedTexts([text]);
  if (!vector || vector.length !== 1536) throw new Error("Embedding model returned an invalid vector.");
  return vector;
}
