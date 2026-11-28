import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { LEAD_STAGES, customerUpdateForLeadStage } from "@/lib/leads";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ leadStatus: z.enum(LEAD_STAGES) });

/** Moves a lead to a new stage and keeps the customer's status consistent with it. */
export async function PATCH(request: Request, context: RouteContext<"/api/customers/[id]/lead-status">) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid customer id.");
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  const { data: customer, error } = await supabase.from("customers").select("id, purchased_at").eq("id", id.data).maybeSingle();
  if (error) return serverError("leads.load", error);
  if (!customer) return jsonError(404, "Customer not found.");

  const { error: updateError } = await supabase.from("customers")
    .update(customerUpdateForLeadStage(body.value.leadStatus, { purchasedAt: customer.purchased_at })).eq("id", id.data);
  if (updateError) return serverError("leads.update", updateError);
  return NextResponse.json({ ok: true });
}
