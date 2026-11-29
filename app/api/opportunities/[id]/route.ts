import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";
import { opportunityUpdateSchema } from "@/lib/validation/schemas";

/** Updates an opportunity's status. */
export async function PATCH(request: Request, context: RouteContext<"/api/opportunities/[id]">) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid opportunity id.");
  const body = await parseBody(request, opportunityUpdateSchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("opportunities").update({ status: body.value.status }).eq("id", id.data).select("id");
  if (error) return serverError("opportunities.update", error);
  if (data.length === 0) return jsonError(404, "Opportunity not found.");
  return NextResponse.json({ ok: true });
}
