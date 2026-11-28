import type { Metadata } from "next";
import { Suspense } from "react";
import { ShieldCheck, Zap } from "lucide-react";
import { AutomationControls, type AutomationSetting } from "@/components/admin/automation-controls";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/shared/badges";
import { EmptyState } from "@/components/shared/empty-state";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, humanize } from "@/lib/format";
import { MATCH_THRESHOLDS } from "@/lib/matching/weights";
import { createClient } from "@/lib/supabase/server";
import type { Enums, Json } from "@/types/database";

export const metadata: Metadata = { title: "Automations" };

const RULES: Record<Enums<"automation_template">, { trigger: string; condition: (config: Record<string, Json | undefined>) => string; action: string }> = {
  new_inventory_match: {
    trigger: "A vehicle is added to inventory",
    condition: (config) => `A customer matches it with a score of ${config.minScore ?? MATCH_THRESHOLDS.strong} or higher`,
    action: "Create an opportunity and notify the assigned salesperson",
  },
  dormant_lead_recovery: {
    trigger: "Daily scheduled check",
    condition: (config) => `Customer has not been contacted for ${config.dormantDays ?? 60} days and has not purchased`,
    action: "Create a follow-up task and flag the customer for review",
  },
  high_intent_customer: {
    trigger: "A customer's profile is updated",
    condition: () => "Purchase intent is high",
    action: "Notify the assigned salesperson and mark open opportunities as priority",
  },
};

function settingFor(template: Enums<"automation_template">, config: Record<string, Json | undefined>): AutomationSetting | null {
  if (template === "new_inventory_match") {
    return { key: "minScore", label: "Minimum match score", value: Number(config.minScore ?? MATCH_THRESHOLDS.strong), min: 50, max: 100 };
  }
  if (template === "dormant_lead_recovery") {
    return { key: "dormantDays", label: "Days without contact", value: Number(config.dormantDays ?? 60), min: 7, max: 365 };
  }
  return null;
}

function describeDetails(details: Json): string {
  if (!details || typeof details !== "object" || Array.isArray(details)) return "";
  return Object.entries(details).map(([key, value]) => `${humanize(key.replace(/([A-Z])/g, " $1").toLowerCase())}: ${value}`).join(" · ");
}

async function AutomationsContent() {
  const supabase = await createClient();
  const [automations, runs] = await Promise.all([
    supabase.from("automations").select("*").order("created_at"),
    supabase.from("automation_runs").select("id, trigger, trigger_ref, status, items_created, details, started_at, automations(name)")
      .order("started_at", { ascending: false }).limit(25),
  ]);
  if (automations.error) throw new Error(`Could not load automations: ${automations.error.message}`);
  if (runs.error) throw new Error(`Could not load automation history: ${runs.error.message}`);

  if (automations.data.length === 0) {
    return <EmptyState icon={Zap} title="No automations configured" description="Automation templates are created when the dealership is set up." />;
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="grid gap-4 lg:grid-cols-3">
        {automations.data.map((automation) => {
          const config = (automation.config && typeof automation.config === "object" && !Array.isArray(automation.config) ? automation.config : {}) as Record<string, Json | undefined>;
          const rule = RULES[automation.template];
          return (
            <Card key={automation.id}>
              <CardHeader>
                <CardTitle className="text-base">{automation.name}</CardTitle>
                <CardDescription>{automation.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <dl className="flex flex-col gap-2 text-sm">
                  {([["When", rule.trigger], ["If", rule.condition(config)], ["Then", rule.action]] as const).map(([term, text]) => (
                    <div key={term} className="flex gap-3">
                      <dt className="w-10 shrink-0 text-xs font-medium uppercase text-muted-foreground">{term}</dt>
                      <dd>{text}</dd>
                    </div>
                  ))}
                </dl>
                <AutomationControls automationId={automation.id} name={automation.name} isEnabled={automation.is_enabled} setting={settingFor(automation.template, config)} />
              </CardContent>
            </Card>
          );
        })}
      </div>

      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className="mb-3 text-sm font-medium text-muted-foreground">Run history</h2>
        {runs.data.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No automations have run yet. Use “Run now” on any automation to try it.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Automation</TableHead>
                  <TableHead>Started</TableHead>
                  <TableHead>Triggered by</TableHead>
                  <TableHead>Result</TableHead>
                  <TableHead className="text-right">Created</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {runs.data.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell className="font-medium">{run.automations.name}</TableCell>
                    <TableCell>{formatDateTime(run.started_at)}</TableCell>
                    <TableCell>{run.trigger === "event" ? "Event" : run.trigger === "schedule" ? "Schedule" : "Manual run"}</TableCell>
                    <TableCell><StatusBadge value={run.status} /></TableCell>
                    <TableCell className="text-right tabular-nums">{run.items_created}</TableCell>
                    <TableCell className="max-w-md whitespace-normal text-xs text-muted-foreground">{describeDetails(run.details)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </section>
    </div>
  );
}

export default function AutomationsPage() {
  return (
    <>
      <PageHeader title="Automations" description="Rules that find follow-ups for you. Turn each one on or off, run it now, and check what every run created." />
      <p className="mb-6 flex items-start gap-2 rounded-md border bg-muted/40 p-3 text-sm">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        Automations only create internal opportunities, tasks and staff notifications. Nothing is ever sent to a customer automatically; a salesperson decides on every customer-facing message.
      </p>
      <Suspense fallback={<CardGridSkeleton cards={3} />}>
        <AutomationsContent />
      </Suspense>
    </>
  );
}
