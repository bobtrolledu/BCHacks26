import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ ownerId: z.uuid() });
const TABLE = { customer: "customers", opportunity: "opportunities", task: "tasks" } as const;

/** Gives a flagged record an owner, chosen from the dealership's managers, and closes the review. */
export async function PATCH(request: Request, context: RouteContext<"/api/ownership-reviews/[id]">) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid review id.");
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  try {
    const supabase = await createClient();
    const [review, owner] = await Promise.all([
      supabase.from("ownership_reviews").select("id, record_type, record_id, resolved_at").eq("id", id.data).maybeSingle(),
      // RLS returns users of this dealership only, so a manager elsewhere is never found.
      supabase.from("users").select("id").eq("id", body.value.ownerId).eq("role", "manager").maybeSingle(),
    ]);
    if (review.error) throw new Error(review.error.message);
    if (owner.error) throw new Error(owner.error.message);
    if (!review.data) return jsonError(404, "That record is not waiting for an owner.");
    if (review.data.resolved_at) return jsonError(409, "Someone has already assigned this record.");
    if (!owner.data) return jsonError(400, "Choose a manager from this dealership.");

    const table = TABLE[review.data.record_type as keyof typeof TABLE];
    if (!table) throw new Error(`Unknown record type ${review.data.record_type}`);
    const updated = await supabase.from(table).update({ assigned_user_id: owner.data.id }).eq("id", review.data.record_id);
    if (updated.error) throw new Error(updated.error.message);
    const closed = await supabase.from("ownership_reviews")
      .update({ resolved_at: new Date().toISOString(), resolved_by: auth.value.id }).eq("id", id.data).is("resolved_at", null);
    if (closed.error) throw new Error(closed.error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return serverError("ownership.assign", error);
  }
}
