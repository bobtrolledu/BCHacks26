import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ status: z.enum(["open", "done", "dismissed"]) });

/** Marks a follow-up task as done, dismissed or open again. */
export async function PATCH(request: Request, context: RouteContext<"/api/tasks/[id]">) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid task id.");
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  const { data, error } = await supabase.from("tasks").update({ status: body.value.status }).eq("id", id.data).select("id");
  if (error) {
    if (error.code === "23505") return jsonError(409, "An open task of this kind already exists for this customer.");
    return serverError("tasks.update", error);
  }
  if (data.length === 0) return jsonError(404, "Task not found.");
  return NextResponse.json({ ok: true });
}
