import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { BellRing, Car, Flame, Moon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ScoreBadge } from "@/components/shared/badges";
import { CardGridSkeleton, TableSkeleton } from "@/components/shared/skeletons";
import { StatCard } from "@/components/shared/stat-card";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getDashboardData } from "@/lib/db/dashboard";
import { AGING_DAYS } from "@/lib/db/vehicles";
import { formatRelative } from "@/lib/format";
import { ATTENTION_DAYS } from "@/lib/insights/proactive";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Overview" };

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

async function Dashboard() {
  const { counts, attention, toContact } = await getDashboardData(await createClient());

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Leads waiting on a call" value={counts.leadsWaiting} icon={Flame}
          hint={`Ready to buy, no contact in ${ATTENTION_DAYS}+ days`} href="#attention" action="See who"
        />
        <StatCard
          label="Uncontacted opportunities" value={counts.uncontactedOpportunities} icon={BellRing}
          hint="Matched to a vehicle, nobody has reached out" href="/customers/matches?status=new" action="Open matches"
        />
        <StatCard
          label="Dormant customers" value={counts.dormantCustomers} icon={Moon}
          hint="Went quiet without buying" href="/customers?status=dormant" action="Open customers"
        />
        <StatCard
          label="Aging vehicles" value={counts.agingVehicles} icon={Car}
          hint={`On the lot ${AGING_DAYS}+ days`} href="/admin/inventory?age=aging" action="Open inventory"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card id="attention" className="scroll-mt-6">
          <CardHeader>
            <CardTitle>Leads requiring attention</CardTitle>
            <CardDescription>High intent, no contact in over {ATTENTION_DAYS} days. Longest wait first.</CardDescription>
          </CardHeader>
          <CardContent>
            {attention.length === 0 ? <Empty>Every high-intent lead has been contacted recently.</Empty> : (
              <ul className="divide-y">
                {attention.map((customer) => (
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
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-300">Last contact {formatRelative(customer.last_contacted_at).toLowerCase()}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Best opportunities to contact</CardTitle>
            <CardDescription>
              Uncontacted matches, strongest first. <Link href="/customers/matches?status=new" className="underline">View all</Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            {toContact.length === 0 ? <Empty>Every opportunity has been contacted.</Empty> : (
              <ul className="divide-y">
                {toContact.map((opportunity) => (
                  <li key={opportunity.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div>
                      <Link href={`/customers/${opportunity.customers.id}`} className="text-sm font-medium hover:underline">
                        {opportunity.customers.first_name} {opportunity.customers.last_name}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {opportunity.vehicles.year} {opportunity.vehicles.make} {opportunity.vehicles.model} · {opportunity.users?.full_name ?? "Unassigned"}
                      </p>
                    </div>
                    <ScoreBadge score={opportunity.score} />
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

/** The manager's to-do list: four counts that each link to where the work is done, and the two lists to act on first. */
export default function AdminPage() {
  return (
    <>
      <PageHeader title="Overview" description="What needs action today. Each number opens the page where you deal with it; trends are in Analytics." />
      <Suspense fallback={<><CardGridSkeleton cards={4} /><TableSkeleton /></>}>
        <Dashboard />
      </Suspense>
    </>
  );
}
