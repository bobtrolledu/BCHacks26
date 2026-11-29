import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiCustomer, serverError } from "@/lib/api/respond";
import { requestContact } from "@/lib/portal/data";

const bodySchema = z.object({ vehicleId: z.uuid() });

/** Records that the signed-in customer wants to be contacted about a vehicle. Safe to repeat. */
export async function POST(request: Request) {
  const auth = await requireApiCustomer();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  try {
    const result = await requestContact(auth.value, body.value.vehicleId);
    if (!result.ok) return jsonError(404, "That vehicle is no longer available.");
    return NextResponse.json({ ok: true, alreadyRequested: result.alreadyRequested });
  } catch (error) {
    return serverError("portal.interest", error);
  }
}
