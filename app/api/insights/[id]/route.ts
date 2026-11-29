import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ frequency: z.enum(["none", "daily", "weekly"]) });

/** Changes how often a saved insight re-runs. */
export async function PATCH(request: Request, context: RouteContext<"/api/insights/[id]">) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid insight id.");
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  const { data, error } = await supabase.from("insights").update({ frequency: body.value.frequency }).eq("id", id.data).select("id");
  if (error) return serverError("insights.update", error);
  if (data.length === 0) return jsonError(404, "Insight not found.");
  return NextResponse.json({ ok: true });
}

export async function DELETE(_request: Request, context: RouteContext<"/api/insights/[id]">) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid insight id.");

  const supabase = await createClient();
  const { data, error } = await supabase.from("insights").delete().eq("id", id.data).select("id");
  if (error) return serverError("insights.delete", error);
  if (data.length === 0) return jsonError(404, "Insight not found.");
  return NextResponse.json({ ok: true });
}
