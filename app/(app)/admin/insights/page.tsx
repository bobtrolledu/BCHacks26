import type { Metadata } from "next";
import { Suspense } from "react";
import { BarChart, CHART_PRIMARY, CHART_SECONDARY } from "@/components/charts/bar-chart";
import { PageHeader } from "@/components/layout/page-header";
import { InsightDetails } from "@/components/insights/insight-details";
import { InsightQueryPanel } from "@/components/insights/insight-query-panel";
import { SavedInsightActions } from "@/components/insights/saved-insight-actions";
import { CardGridSkeleton, TableSkeleton } from "@/components/shared/skeletons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getTrendData } from "@/lib/db/dashboard";
import { formatRelative, humanize } from "@/lib/format";
import { generateProactiveInsights } from "@/lib/insights/proactive";
import type { InsightResult } from "@/lib/insights/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Insights" };

async function ProactiveInsights() {
  const insights = await generateProactiveInsights(await createClient());
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {insights.map((insight) => (
        <Card key={insight.title}>
          <CardHeader>
            <CardTitle className="text-base">{insight.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-4xl font-semibold tabular-nums">{insight.count}</p>
            <p className="mt-2 text-sm text-muted-foreground">{insight.summary}</p>
            <details className="mt-4 group">
              <summary className="cursor-pointer text-sm font-medium underline-offset-2 hover:underline">
                Customers, evidence and next step
              </summary>
              <div className="mt-4">
                <InsightDetails result={insight} />
              </div>
            </details>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

async function Trends() {
  const data = await getTrendData(await createClient());
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>What customers want against what is in stock</CardTitle>
          <CardDescription>Customers who asked for each type, next to vehicles available now.</CardDescription>
        </CardHeader>
        <CardContent>
          <BarChart
            data={data.demandVsSupply.map((row) => ({ label: row.bodyType === "suv" ? "SUV" : humanize(row.bodyType), wanted: row.wanted, inStock: row.inStock }))}
            series={[{ key: "wanted", label: "Customers asking", color: CHART_PRIMARY }, { key: "inStock", label: "In stock", color: CHART_SECONDARY }]}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>How long stock has been on the lot</CardTitle>
          <CardDescription>Available vehicles by days on the lot.</CardDescription>
        </CardHeader>
        <CardContent>
          <BarChart data={data.aging} series={[{ key: "vehicles", label: "Vehicles", color: CHART_PRIMARY }]} />
        </CardContent>
      </Card>
    </div>
  );
}

async function SavedInsights() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("insights").select("id, title, summary, customer_count, frequency, last_run_at, result")
    .eq("is_saved", true).order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load saved insights: ${error.message}`);
  if (data.length === 0) {
    return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">No saved insights yet. Ask a question above and choose “Save insight” to track it over time.</p>;
  }

  return (
    <div className="flex flex-col gap-3">
      {data.map((insight) => (
        <Card key={insight.id}>
          <CardContent className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-4">
                <p className="text-3xl font-semibold tabular-nums">{insight.customer_count}</p>
                <div>
                  <p className="text-sm font-medium">{insight.title}</p>
                  <p className="text-sm text-muted-foreground">{insight.summary}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Last run {formatRelative(insight.last_run_at).toLowerCase()}</p>
                </div>
              </div>
              <SavedInsightActions insightId={insight.id} frequency={insight.frequency} title={insight.title} />
            </div>
            <details>
              <summary className="cursor-pointer text-sm font-medium underline-offset-2 hover:underline">Latest result</summary>
              <div className="mt-4">
                <InsightDetails result={insight.result as unknown as InsightResult} />
              </div>
            </details>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function InsightsPage() {
  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Insights"
        description="Ask a question about your customers and inventory, or start from an opportunity found for you. Every answer lists its evidence."
      />
      <section aria-labelledby="proactive-heading" className="-mt-6">
        <h2 id="proactive-heading" className="mb-3 text-sm font-medium text-muted-foreground">Found for you, from live data</h2>
        <Suspense fallback={<CardGridSkeleton cards={3} />}>
          <ProactiveInsights />
        </Suspense>
      </section>
      <InsightQueryPanel />
      <section aria-labelledby="trends-heading">
        <h2 id="trends-heading" className="mb-3 text-sm font-medium text-muted-foreground">Trends</h2>
        <Suspense fallback={<CardGridSkeleton cards={2} />}>
          <Trends />
        </Suspense>
      </section>
      <section aria-labelledby="saved-heading">
        <h2 id="saved-heading" className="mb-3 text-sm font-medium text-muted-foreground">Saved insights</h2>
        <Suspense fallback={<TableSkeleton rows={2} />}>
          <SavedInsights />
        </Suspense>
      </section>
    </div>
  );
}
