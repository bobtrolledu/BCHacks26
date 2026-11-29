import { NextResponse } from "next/server";
import { requireApiUser, serverError } from "@/lib/api/respond";
import { countUnseenMatchEvents } from "@/lib/db/match-events";
import { createClient } from "@/lib/supabase/server";

/** How many match events the signed-in manager has not seen yet, for the sidebar badge. */
export async function GET() {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  try {
    const count = await countUnseenMatchEvents(await createClient(), auth.value.id);
    return NextResponse.json({ count });
  } catch (error) {
    return serverError("matches.unseen", error);
  }
}
