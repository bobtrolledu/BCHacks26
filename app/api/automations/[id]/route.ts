import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

const bodySchema = z
  .object({
    isEnabled: z.boolean().optional(),
    minScore: z.number().int().min(50).max(100).optional(),
    dormantDays: z.number().int().min(7).max(365).optional(),
  })
  .refine((value) => Object.values(value).some((field) => field !== undefined), { message: "Nothing to update." });

const SETTING_BY_TEMPLATE = { new_inventory_match: "minScore", dormant_lead_recovery: "dormantDays", high_intent_customer: null } as const;

/** Turns an automation on or off, or changes its threshold. Managers only. */
export async function PATCH(request: Request, context: RouteContext<"/api/automations/[id]">) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid automation id.");
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  const { data: automation, error } = await supabase.from("automations").select("id, template, config").eq("id", id.data).maybeSingle();
  if (error) return serverError("automations.load", error);
  if (!automation) return jsonError(404, "Automation not found.");

  const setting = SETTING_BY_TEMPLATE[automation.template];
  const value = setting ? body.value[setting] : undefined;
  const config: Json | undefined = value === undefined ? undefined : { ...(automation.config as Record<string, Json>), [setting!]: value };

  const { error: updateError } = await supabase.from("automations")
    .update({ ...(body.value.isEnabled === undefined ? {} : { is_enabled: body.value.isEnabled }), ...(config ? { config } : {}) })
    .eq("id", id.data);
  if (updateError) return serverError("automations.update", updateError);
  return NextResponse.json({ ok: true });
}
