import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { runAutomation } from "@/lib/automations/engine";
import { jsonError, serverError } from "@/lib/api/respond";
import { getServerEnv } from "@/lib/env/server";
import { isInsightDue, rerunSavedInsight } from "@/lib/insights/saved";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClientForUser } from "@/lib/supabase/impersonate";

function authorized(request: Request): boolean {
  const expected = Buffer.from(`Bearer ${getServerEnv().CRON_SECRET}`);
  const provided = Buffer.from(request.headers.get("authorization") ?? "");
  return provided.length === expected.length && timingSafeEqual(provided, expected);
}

/**
 * Daily scheduled job (Vercel Cron). For each dealership it runs the dormant
 * lead check and re-runs saved insights that are due. Each dealership's work
 * runs as one of its own managers, so RLS keeps tenants apart.
 */
export async function GET(request: Request) {
  if (!authorized(request)) return jsonError(401, "Unauthorized.");

  try {
    const admin = createAdminClient();
    const { data: managers, error } = await admin.from("users").select("dealership_id, email").eq("role", "manager").order("created_at");
    if (error) return serverError("cron.managers", error);
    const managerByDealership = new Map<string, string>();
    for (const manager of managers) if (!managerByDealership.has(manager.dealership_id)) managerByDealership.set(manager.dealership_id, manager.email);

    const summary: { dealershipId: string; dormantRecovery: string; tasksCreated: number; insightsRerun: number }[] = [];
    for (const [dealershipId, email] of managerByDealership) {
      const db = await createClientForUser(email);
      const outcome = await runAutomation(db, dealershipId, "dormant_lead_recovery", { type: "schedule", ref: "daily" });

      const insights = await db.from("insights").select("id, frequency, last_run_at").eq("is_saved", true).neq("frequency", "none");
      if (insights.error) throw new Error(insights.error.message);
      let insightsRerun = 0;
      for (const insight of insights.data) {
        if (!isInsightDue(insight.frequency, insight.last_run_at)) continue;
        try {
          await rerunSavedInsight(db, insight.id);
          insightsRerun += 1;
        } catch (insightError) {
          console.error("[cron.insight]", insightError instanceof Error ? insightError.message : insightError);
        }
      }
      summary.push({ dealershipId, dormantRecovery: outcome.status, tasksCreated: outcome.itemsCreated, insightsRerun });
    }
    return NextResponse.json({ ok: true, dealerships: summary });
  } catch (error) {
    return serverError("cron.automations", error);
  }
}
