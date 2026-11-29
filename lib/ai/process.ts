import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { storeEmbeddings } from "./embed";
import { validateExtraction, type ValidatedExtraction } from "./extraction";
import { chatModel, generateStructured } from "./openai";
import { EXTRACTION_PROMPT_VERSION, EXTRACTION_SYSTEM_PROMPT } from "./prompts";
import { extractionSchema } from "./schemas";

type Db = SupabaseClient<Database>;

export interface ProcessResult {
  conversationId: string;
  customerId: string;
  status: "processed" | "skipped";
  preferencesStored: number;
  rejected: ValidatedExtraction["rejected"];
}

const TYPE_LABELS = { email: "Email", sms: "Text message", call: "Phone call (staff summary)", note: "Internal staff note" } as const;
const DIRECTION_LABELS = { inbound: "from the customer", outbound: "from the dealership to the customer", internal: "written by dealership staff" } as const;

/**
 * Extracts preferences from one conversation and stores them next to (never
 * instead of) the original text. Re-running replaces the earlier extraction
 * for that conversation, so the operation is idempotent.
 */
export async function processConversation(db: Db, conversationId: string): Promise<ProcessResult> {
  const { data: conversation, error } = await db
    .from("conversations")
    .select("id, dealership_id, customer_id, type, direction, subject, content, occurred_at")
    .eq("id", conversationId)
    .single();
  if (error) throw new Error(`Could not load conversation: ${error.message}`);

  const base = { conversationId, customerId: conversation.customer_id };
  // Messages written by the dealership to the customer contain no customer statements.
  if (conversation.direction === "outbound") return { ...base, status: "skipped", preferencesStored: 0, rejected: [] };

  const raw = await generateStructured({
    schema: extractionSchema,
    name: "conversation_extraction",
    system: EXTRACTION_SYSTEM_PROMPT,
    user: [
      `Type: ${TYPE_LABELS[conversation.type]}, ${DIRECTION_LABELS[conversation.direction]}`,
      conversation.subject ? `Subject: ${conversation.subject}` : "",
      "Conversation:",
      conversation.content,
    ].filter(Boolean).join("\n"),
  });
  const extraction = validateExtraction(raw, `${conversation.subject ?? ""}\n${conversation.content}`);

  // Only now that the new result is validated do we replace the previous one
  // (deleting an extraction cascades to the preferences it produced).
  const removed = await db.from("conversation_extractions").delete().eq("conversation_id", conversationId);
  if (removed.error) throw new Error(`Could not replace extraction: ${removed.error.message}`);

  const averageConfidence = extraction.preferences.length
    ? extraction.preferences.reduce((sum, pref) => sum + pref.confidence, 0) / extraction.preferences.length
    : null;
  const inserted = await db
    .from("conversation_extractions")
    .insert({
      dealership_id: conversation.dealership_id,
      conversation_id: conversationId,
      model: chatModel(),
      prompt_version: EXTRACTION_PROMPT_VERSION,
      raw_output: JSON.parse(JSON.stringify({ model_output: raw, rejected: extraction.rejected })),
      summary: extraction.summary,
      purchase_intent: extraction.purchaseIntent,
      purchase_timeline: extraction.purchaseTimeline,
      trade_in: extraction.tradeIn,
      confidence: averageConfidence === null ? null : Number(averageConfidence.toFixed(2)),
    })
    .select("id")
    .single();
  if (inserted.error) throw new Error(`Could not save extraction: ${inserted.error.message}`);

  if (extraction.preferences.length > 0) {
    const { error: preferenceError } = await db.from("customer_preferences").insert(
      extraction.preferences.map((preference) => ({
        dealership_id: conversation.dealership_id,
        customer_id: conversation.customer_id,
        conversation_id: conversationId,
        extraction_id: inserted.data.id,
        category: preference.category,
        polarity: preference.polarity,
        strength: preference.strength,
        value_text: preference.valueText,
        value_number: preference.valueNumber,
        normalized_value: preference.normalizedValue,
        confidence: Number(preference.confidence.toFixed(2)),
        evidence_quote: preference.evidenceQuote,
        stated_at: conversation.occurred_at,
        source: "ai" as const,
      })),
    );
    if (preferenceError) throw new Error(`Could not save preferences: ${preferenceError.message}`);
  }

  return { ...base, status: "processed", preferencesStored: extraction.preferences.length, rejected: extraction.rejected };
}

/** Embeds a conversation's text so it can be found by meaning. Dealership replies are not embedded. */
export async function embedConversation(db: Db, conversationId: string): Promise<void> {
  const { data, error } = await db
    .from("conversations").select("id, dealership_id, direction, subject, content").eq("id", conversationId).single();
  if (error) throw new Error(`Could not load conversation: ${error.message}`);
  if (data.direction === "outbound") return;
  await storeEmbeddings(db, [{
    type: "conversation", sourceId: data.id, dealershipId: data.dealership_id,
    text: data.subject ? `${data.subject}\n\n${data.content}` : data.content,
  }]);
}
