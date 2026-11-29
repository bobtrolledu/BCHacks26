import { NextResponse } from "next/server";
import { z } from "zod";
import { runAutomation } from "@/lib/automations/engine";
import { jsonError, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";

/** Runs an automation immediately across the whole dealership. Managers only. */
export async function POST(_request: Request, context: RouteContext<"/api/automations/[id]/run">) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid automation id.");

  const supabase = await createClient();
  const { data: automation, error } = await supabase.from("automations").select("template").eq("id", id.data).maybeSingle();
  if (error) return serverError("automations.run.load", error);
  if (!automation) return jsonError(404, "Automation not found.");

  const outcome = await runAutomation(supabase, auth.value.dealershipId, automation.template, { type: "manual", ref: auth.value.email });
  return NextResponse.json(outcome);
}
