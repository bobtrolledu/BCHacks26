import { NextResponse } from "next/server";
import { requireApiUser, serverError } from "@/lib/api/respond";
import { markMatchFeedSeen } from "@/lib/db/match-events";
import { createClient } from "@/lib/supabase/server";

/** Marks every match event so far as seen by the signed-in manager. Sent when they leave the New matches page. */
export async function POST() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  try {
    await markMatchFeedSeen(await createClient(), auth.value.id, auth.value.dealershipId);
  } catch (error) {
    return serverError("matches.seen", error);
  }
  return NextResponse.json({ ok: true });
}
