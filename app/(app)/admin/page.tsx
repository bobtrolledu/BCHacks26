import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BellRing, Car, Flame, HeartHandshake, Moon, Target, Users } from "lucide-react";
import { BarChart } from "@/components/charts/bar-chart";
import { PageHeader } from "@/components/layout/page-header";
import { ScoreBadge, StatusBadge } from "@/components/shared/badges";
import { CardGridSkeleton, TableSkeleton } from "@/components/shared/skeletons";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDashboardData } from "@/lib/db/dashboard";
import { formatRelative } from "@/lib/format";
import { ATTENTION_DAYS, generateProactiveInsights } from "@/lib/insights/proactive";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Overview" };

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

async function Dashboard() {
  const data = await getDashboardData(await createClient());
  const { kpis } = data;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total customers" value={kpis.totalCustomers} icon={Users} />
        <StatCard label="Dormant customers" value={kpis.dormantCustomers} hint="No recent contact, not purchased" icon={Moon} />
        <StatCard label="High-intent leads" value={kpis.highIntentLeads} hint="Said they are ready to buy" icon={Flame} />
        <StatCard label="Vehicles in inventory" value={kpis.availableVehicles} hint="Available for sale" icon={Car} />
        <StatCard label="Active opportunities" value={kpis.activeOpportunities} hint="New, contacted or interested" icon={Target} />
        <StatCard label="Uncontacted opportunities" value={kpis.uncontactedOpportunities} hint="Matched, nobody has reached out" icon={BellRing} />
        <StatCard label="Recently recovered leads" value={kpis.recoveredLeads} hint="Re-engaged, or converted in the last 30 days" icon={HeartHandshake} />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Recent opportunities</CardTitle>
            <CardDescription><Link href="/customers/matches" className="underline">View all matches</Link></CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentOpportunities.length === 0 ? <Empty>No opportunities yet.</Empty> : (
              <ul className="divide-y">
                {data.recentOpportunities.map((opportunity) => (
                  <li key={opportunity.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <Link href={`/customers/${opportunity.customers.id}`} className="text-sm font-medium hover:underline">
                        {opportunity.customers.first_name} {opportunity.customers.last_name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {opportunity.vehicles.year} {opportunity.vehicles.make} {opportunity.vehicles.model} · {opportunity.users?.full_name ?? "Unassigned"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge value={opportunity.status} />
                      <ScoreBadge score={opportunity.score} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Leads requiring attention</CardTitle>
            <CardDescription>High intent, no contact in over {ATTENTION_DAYS} days. Longest wait first.</CardDescription>
          </CardHeader>
          <CardContent>
            {data.attention.length === 0 ? <Empty>Every high-intent lead has been contacted recently.</Empty> : (
              <ul className="divide-y">
                {data.attention.map((customer) => (
                  <li key={customer.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <Link href={`/customers/${customer.id}`} className="text-sm font-medium hover:underline">
                        {customer.first_name} {customer.last_name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {customer.users?.full_name ?? "Unassigned"}
                        {customer.customer_profiles?.purchase_timeline ? ` · wants to buy ${customer.customer_profiles.purchase_timeline}` : ""}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-amber-700">Last contact {formatRelative(customer.last_contacted_at).toLowerCase()}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Inventory aging</CardTitle>
            <CardDescription>Available vehicles by days on the lot. <Link href="/admin/inventory?age=aging" className="underline">See aging vehicles</Link></CardDescription>
          </CardHeader>
          <CardContent>
            {kpis.availableVehicles === 0 ? <Empty>No vehicles in inventory.</Empty> : (
              <BarChart data={data.aging} series={[{ key: "vehicles", label: "Vehicles", color: "#18181b" }]} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Recent automation activity</CardTitle>
            <CardDescription><Link href="/admin/automations" className="underline">Manage automations</Link></CardDescription>
          </CardHeader>
          <CardContent>
            {data.runs.length === 0 ? <Empty>No automations have run yet.</Empty> : (
              <ul className="divide-y">
                {data.runs.map((run) => (
                  <li key={run.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <p className="text-sm font-medium">{run.automations.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatRelative(run.started_at)} · {run.items_created} {run.items_created === 1 ? "item" : "items"} created
                      </p>
                    </div>
                    <StatusBadge value={run.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

async function LatestInsights() {
  const insights = await generateProactiveInsights(await createClient());
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      {insights.map((insight) => (
        <Link key={insight.title} href="/admin/insights" className="rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
          <Card className="h-full transition-colors hover:bg-muted/40">
            <CardContent>
              <p className="text-sm font-medium">{insight.title}</p>
              <p className="mt-1 text-3xl font-semibold tabular-nums">{insight.count}</p>
              <p className="mt-1 text-sm text-muted-foreground">{insight.summary}</p>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}

export default function AdminPage() {
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Dealership overview" description="Leads, inventory and opportunities at a glance. Every figure is live." />
      <section aria-labelledby="insights-heading" className="-mt-2">
        <h2 id="insights-heading" className="mb-3 text-sm font-medium text-muted-foreground">Latest insights</h2>
        <Suspense fallback={<CardGridSkeleton cards={3} />}>
          <LatestInsights />
        </Suspense>
      </section>
      <Suspense fallback={<><CardGridSkeleton cards={8} /><TableSkeleton /></>}>
        <Dashboard />
      </Suspense>
    </div>
  );
}
