import { after, NextResponse } from "next/server";
import { parseBody, requireApiCustomer, serverError } from "@/lib/api/respond";
import { afterCustomerPreferencesSaved } from "@/lib/automations/customer-events";
import { savePortalPreferences } from "@/lib/portal/data";
import { portalPreferencesSchema } from "@/lib/portal/preferences-form";

/**
 * Saves what the signed-in customer is looking for and rebuilds their profile.
 * Matching them against stock, and telling their manager, happens after the response.
 */
export async function POST(request: Request) {
  const auth = await requireApiCustomer();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, portalPreferencesSchema);
  if (!body.ok) return body.response;

  try {
    const { firstSave } = await savePortalPreferences(auth.value, body.value);
    const customer = auth.value;
    after(() => afterCustomerPreferencesSaved(customer.dealershipId, customer.id, firstSave ? "customer_signed_up" : "preferences_updated"));
  } catch (error) {
    return serverError("portal.preferences", error);
  }
  return NextResponse.json({ ok: true });
}
