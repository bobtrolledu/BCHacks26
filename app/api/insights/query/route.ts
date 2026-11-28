import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { answerInsightQuery } from "@/lib/insights/query";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ query: z.string().trim().min(3, "Enter a longer question.").max(400) });

/** Answers a manager's question with a structured insight. */
export async function POST(request: Request) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  try {
    return NextResponse.json(await answerInsightQuery(await createClient(), body.value.query));
  } catch (error) {
    return serverError("insights.query", error);
  }
}
