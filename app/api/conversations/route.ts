import { NextResponse } from "next/server";
import { analyzeConversation } from "@/lib/ai/ingest";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";
import { conversationInputSchema } from "@/lib/validation/schemas";

/** Records a conversation as an immutable source record, then extracts preferences from it. */
export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, conversationInputSchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  const input = body.value;
  const occurredAt = input.occurredAt ?? new Date().toISOString();
  if (new Date(occurredAt).getTime() > Date.now() + 60_000) {
    return jsonError(400, "The conversation date cannot be in the future.");
  }

  // RLS hides customers from other dealerships, so a missing row means "not yours".
  const { data: customer, error: customerError } = await supabase
    .from("customers").select("id, last_contacted_at").eq("id", input.customerId).maybeSingle();
  if (customerError) return serverError("conversations.loadCustomer", customerError);
  if (!customer) return jsonError(404, "Customer not found.");

  const { data: conversation, error } = await supabase
    .from("conversations")
    .insert({
      dealership_id: auth.value.dealershipId,
      customer_id: input.customerId,
      user_id: auth.value.id,
      type: input.type,
      direction: input.direction,
      subject: input.subject || null,
      content: input.content,
      occurred_at: occurredAt,
      source: "manual",
    })
    .select("id")
    .single();
  if (error) return serverError("conversations.insert", error);

  const isContact = input.direction !== "internal";
  const isNewer = !customer.last_contacted_at || occurredAt > customer.last_contacted_at;
  if (isContact && isNewer) {
    const { error: updateError } = await supabase
      .from("customers").update({ last_contacted_at: occurredAt }).eq("id", input.customerId);
    if (updateError) return serverError("conversations.updateLastContact", updateError);
  }

  // The source record is saved; analysis problems are reported as a warning, not a failure.
  try {
    const outcome = await analyzeConversation(supabase, conversation.id);
    return NextResponse.json({ id: conversation.id, ...outcome }, { status: 201 });
  } catch (analysisError) {
    console.error("[conversations.analyze]", analysisError instanceof Error ? analysisError.message : analysisError);
    return NextResponse.json(
      { id: conversation.id, analyzed: false, preferencesFound: 0, intentBecameHigh: false, warning: "The conversation was saved, but it could not be analyzed." },
      { status: 201 },
    );
  }
}
