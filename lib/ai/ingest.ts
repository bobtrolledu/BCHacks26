import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { AiError } from "./openai";
import { embedConversation, processConversation } from "./process";
import { refreshCustomerProfile } from "./profile";

type Db = SupabaseClient<Database>;

export interface IngestOutcome {
  /** False when the AI step failed; the conversation itself is always kept. */
  analyzed: boolean;
  preferencesFound: number;
  intentBecameHigh: boolean;
  warning: string | null;
}

/**
 * Runs the full AI pipeline for one saved conversation: extract preferences,
 * rebuild the customer's profile and embed the text. Failures in the AI
 * provider are reported, not thrown, because the source record is already safe.
 */
export async function analyzeConversation(db: Db, conversationId: string): Promise<IngestOutcome> {
  try {
    const result = await processConversation(db, conversationId);
    const { row, previousIntent } = await refreshCustomerProfile(db, result.customerId);
    await embedConversation(db, conversationId).catch((error: unknown) => {
      console.error("[ingest.embed]", error instanceof Error ? error.message : error);
    });
    return {
      analyzed: true,
      preferencesFound: result.preferencesStored,
      intentBecameHigh: row.purchase_intent === "high" && previousIntent !== "high",
      warning: null,
    };
  } catch (error) {
    if (!(error instanceof AiError)) throw error;
    console.error("[ingest.analyze]", error.message);
    return {
      analyzed: false, preferencesFound: 0, intentBecameHigh: false,
      warning: "The conversation was saved, but AI analysis is unavailable right now. It can be analyzed later.",
    };
  }
}
