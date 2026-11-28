import type { Metadata } from "next";
import { Suspense } from "react";
import { BarChart, CHART_PRIMARY, CHART_SECONDARY } from "@/components/charts/bar-chart";
import { PageHeader } from "@/components/layout/page-header";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getAnalyticsData } from "@/lib/db/dashboard";
import { humanize } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Analytics" };

async function Charts() {
  const data = await getAnalyticsData(await createClient());
  const label = (value: string) => (value === "suv" ? "SUV" : humanize(value));

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard label="Total customers" value={data.totals.customers} />
        <StatCard label="Vehicles in inventory" value={data.totals.vehicles} hint="Available for sale" />
        <StatCard label="Active opportunities" value={data.totals.activeOpportunities} hint="New, contacted or interested" />
        <StatCard label="High-intent leads" value={data.totals.highIntent} hint="Said they are ready to buy" />
        <StatCard label="Recovered leads" value={data.totals.recoveredLeads} hint="Re-engaged, or converted in the last 30 days" />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Demand vs. supply by vehicle type</CardTitle>
            <CardDescription>Customers who asked for each type, against vehicles available now.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart
              data={data.demandVsSupply.map((row) => ({ label: label(row.bodyType), wanted: row.wanted, inStock: row.inStock }))}
              series={[{ key: "wanted", label: "Customers asking", color: CHART_PRIMARY }, { key: "inStock", label: "In stock", color: CHART_SECONDARY }]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Inventory aging</CardTitle>
            <CardDescription>Available vehicles by days on the lot.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart data={data.aging} series={[{ key: "vehicles", label: "Vehicles", color: CHART_PRIMARY }]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Leads by stage</CardTitle>
            <CardDescription>Where every customer currently sits in the pipeline.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart data={data.leadsByStage.map((row) => ({ label: label(row.key), leads: row.value }))} series={[{ key: "leads", label: "Leads", color: CHART_PRIMARY }]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Opportunities by status</CardTitle>
            <CardDescription>Customer-to-vehicle matches and how far each has progressed.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart data={data.opportunitiesByStatus.map((row) => ({ label: label(row.key), opportunities: row.value }))} series={[{ key: "opportunities", label: "Opportunities", color: CHART_PRIMARY }]} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Purchase intent</CardTitle>
            <CardDescription>Active and dormant customers by how ready they said they are to buy.</CardDescription>
          </CardHeader>
          <CardContent>
            <BarChart data={data.intent.map((row) => ({ label: label(row.key), customers: row.value }))} series={[{ key: "customers", label: "Customers", color: CHART_PRIMARY }]} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader title="Analytics" description="The numbers behind the dealership: totals, demand against supply, and where leads and opportunities sit." />
      <Suspense fallback={<CardGridSkeleton cards={5} />}>
        <Charts />
      </Suspense>
    </>
  );
}
