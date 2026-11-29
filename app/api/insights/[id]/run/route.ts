import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, requireApiUser, serverError } from "@/lib/api/respond";
import { rerunSavedInsight } from "@/lib/insights/saved";
import { createClient } from "@/lib/supabase/server";

/** Re-runs a saved insight against current data. */
export async function POST(_request: Request, context: RouteContext<"/api/insights/[id]/run">) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid insight id.");

  try {
    const result = await rerunSavedInsight(await createClient(), id.data);
    return result ? NextResponse.json({ count: result.count }) : jsonError(404, "Insight not found.");
  } catch (error) {
    return serverError("insights.run", error);
  }
}
