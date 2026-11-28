import type { Metadata } from "next";
import { Suspense } from "react";
import { BarChart } from "@/components/charts/bar-chart";
import { PageHeader } from "@/components/layout/page-header";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAnalyticsData } from "@/lib/db/dashboard";
import { humanize } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Analytics" };

const DARK = "#18181b";
const MUTED = "#a1a1aa";

async function Charts() {
  const data = await getAnalyticsData(await createClient());
  const label = (value: string) => (value === "suv" ? "SUV" : humanize(value));

  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle>Demand vs. supply by vehicle type</CardTitle>
          <CardDescription>Customers who asked for each type, against vehicles available now.</CardDescription>
        </CardHeader>
        <CardContent>
          <BarChart
            data={data.demandVsSupply.map((row) => ({ label: label(row.bodyType), wanted: row.wanted, inStock: row.inStock }))}
            series={[{ key: "wanted", label: "Customers asking", color: DARK }, { key: "inStock", label: "In stock", color: MUTED }]}
          />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Leads by stage</CardTitle>
          <CardDescription>Where every customer currently sits in the pipeline.</CardDescription>
        </CardHeader>
        <CardContent>
          <BarChart data={data.leadsByStage.map((row) => ({ label: label(row.key), leads: row.value }))} series={[{ key: "leads", label: "Leads", color: DARK }]} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Opportunities by status</CardTitle>
          <CardDescription>Customer-to-vehicle matches and how far each has progressed.</CardDescription>
        </CardHeader>
        <CardContent>
          <BarChart data={data.opportunitiesByStatus.map((row) => ({ label: label(row.key), opportunities: row.value }))} series={[{ key: "opportunities", label: "Opportunities", color: DARK }]} />
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Purchase intent</CardTitle>
          <CardDescription>Active and dormant customers by how ready they said they are to buy.</CardDescription>
        </CardHeader>
        <CardContent>
          <BarChart data={data.intent.map((row) => ({ label: label(row.key), customers: row.value }))} series={[{ key: "customers", label: "Customers", color: DARK }]} />
        </CardContent>
      </Card>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader title="Analytics" description="Trends across leads, inventory and opportunities, from live data." />
      <Suspense fallback={<CardGridSkeleton cards={4} />}>
        <Charts />
      </Suspense>
    </>
  );
}
