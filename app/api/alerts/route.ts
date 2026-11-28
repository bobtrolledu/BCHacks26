import { NextResponse } from "next/server";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { normalizeFreeText, normalizeMake } from "@/lib/matching/normalize";
import { createClient } from "@/lib/supabase/server";
import { alertInputSchema } from "@/lib/validation/schemas";

/** Saves a vehicle alert for a customer. Alerts notify the assigned salesperson. */
export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, alertInputSchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  const input = body.value;

  const { data: customer, error: customerError } = await supabase
    .from("customers").select("id, contact_consent").eq("id", input.customerId).maybeSingle();
  if (customerError) return serverError("alerts.loadCustomer", customerError);
  if (!customer) return jsonError(404, "Customer not found.");
  if (input.notifyCustomer && !customer.contact_consent) {
    return jsonError(400, "This customer has not consented to direct notifications. The alert can only notify the salesperson.");
  }

  const { data, error } = await supabase
    .from("customer_alerts")
    .insert({
      dealership_id: auth.value.dealershipId,
      customer_id: input.customerId,
      created_by: auth.value.id,
      makes: input.makes.map(normalizeMake),
      models: input.models.map(normalizeFreeText),
      body_types: input.bodyTypes,
      drivetrains: input.drivetrains,
      budget_min: input.budgetMin,
      budget_max: input.budgetMax,
      mileage_max: input.mileageMax,
      year_min: input.yearMin,
      features: input.features.map(normalizeFreeText),
      frequency: input.frequency,
      notify_customer: input.notifyCustomer,
    })
    .select("id")
    .single();
  if (error) return serverError("alerts.insert", error);

  return NextResponse.json({ id: data.id }, { status: 201 });
}
