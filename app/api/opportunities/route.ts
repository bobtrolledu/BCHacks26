import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { computeMatches, saveOpportunity } from "@/lib/matching/run";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ customerId: z.uuid(), vehicleId: z.uuid() });

/**
 * Creates (or refreshes) the opportunity for a customer and vehicle. The score
 * and evidence are recomputed on the server; nothing is taken from the client.
 */
export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  try {
    const supabase = await createClient();
    const [match] = await computeMatches(supabase, { ...body.value, minScore: 0 });
    if (!match) return jsonError(400, "This vehicle is not a valid match for this customer, so no opportunity was created.");
    const saved = await saveOpportunity(supabase, auth.value.dealershipId, match, "manual");
    return NextResponse.json(saved, { status: saved.created ? 201 : 200 });
  } catch (error) {
    return serverError("opportunities.create", error);
  }
}
