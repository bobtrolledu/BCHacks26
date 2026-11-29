import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";
import { alertUpdateSchema } from "@/lib/validation/schemas";

const idSchema = z.uuid();

/** Turns an alert on or off. */
export async function PATCH(request: Request, context: RouteContext<"/api/alerts/[id]">) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const id = idSchema.safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid alert id.");
  const body = await parseBody(request, alertUpdateSchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customer_alerts").update({ is_active: body.value.isActive }).eq("id", id.data).select("id");
  if (error) return serverError("alerts.update", error);
  if (data.length === 0) return jsonError(404, "Alert not found.");
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: RouteContext<"/api/alerts/[id]">) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const id = idSchema.safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid alert id.");

  const supabase = await createClient();
  const { data, error } = await supabase.from("customer_alerts").delete().eq("id", id.data).select("id");
  if (error) return serverError("alerts.delete", error);
  if (data.length === 0) return jsonError(404, "Alert not found.");
  return NextResponse.json({ ok: true });
}
