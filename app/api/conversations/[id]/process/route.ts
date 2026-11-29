import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeConversation } from "@/lib/ai/ingest";
import { jsonError, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";

/** Re-runs AI extraction for one conversation and rebuilds the customer's profile. */
export async function POST(_request: Request, context: RouteContext<"/api/conversations/[id]/process">) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid conversation id.");

  const supabase = await createClient();
  const { data, error } = await supabase.from("conversations").select("id").eq("id", id.data).maybeSingle();
  if (error) return serverError("conversations.process.load", error);
  if (!data) return jsonError(404, "Conversation not found.");

  try {
    const outcome = await analyzeConversation(supabase, id.data);
    return outcome.analyzed ? NextResponse.json(outcome) : jsonError(503, outcome.warning ?? "AI analysis is unavailable.");
  } catch (processError) {
    return serverError("conversations.process", processError);
  }
}
