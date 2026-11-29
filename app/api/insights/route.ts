import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { saveInsight } from "@/lib/insights/saved";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  query: z.string().trim().min(3).max(400),
  frequency: z.enum(["none", "daily", "weekly"]).default("weekly"),
});

/** Saves a question as an insight that can re-run on a schedule. Managers only. */
export async function POST(request: Request) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  try {
    const saved = await saveInsight(await createClient(), auth.value, body.value.query, body.value.frequency);
    return NextResponse.json({ id: saved.id }, { status: 201 });
  } catch (error) {
    return serverError("insights.save", error);
  }
}
