import { NextResponse } from "next/server";
import { parseBody, requireApiCustomer, serverError } from "@/lib/api/respond";
import { savePortalPreferences } from "@/lib/portal/data";
import { portalPreferencesSchema } from "@/lib/portal/preferences-form";

/** Saves what the signed-in customer is looking for and rebuilds their profile. */
export async function POST(request: Request) {
  const auth = await requireApiCustomer();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, portalPreferencesSchema);
  if (!body.ok) return body.response;

  try {
    await savePortalPreferences(auth.value, body.value);
  } catch (error) {
    return serverError("portal.preferences", error);
  }
  return NextResponse.json({ ok: true });
}
