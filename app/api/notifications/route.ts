import { NextResponse } from "next/server";
import { requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";

/** Marks all of the signed-in user's notifications as read. */
export async function PATCH() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("user_id", auth.value.id)
    .is("read_at", null);
  if (error) return serverError("notifications.markRead", error);

  return NextResponse.json({ ok: true });
}
