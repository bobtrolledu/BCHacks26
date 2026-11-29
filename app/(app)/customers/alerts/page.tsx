import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bell } from "lucide-react";
import { AlertDialog } from "@/components/customers/alert-dialog";
import { AlertRowActions } from "@/components/customers/alert-row-actions";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TableSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatMoney, formatNumber, humanize } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import type { Tables } from "@/types/database";

export const metadata: Metadata = { title: "Alerts" };

/** Short readable list of what an alert watches for. */
function criteria(alert: Tables<"customer_alerts">): string[] {
  const items = [
    ...alert.makes,
    ...alert.models,
    ...alert.body_types.map((type) => (type === "suv" ? "SUV" : humanize(type))),
    ...alert.drivetrains,
  ];
  if (alert.budget_min !== null && alert.budget_max !== null) items.push(`${formatMoney(alert.budget_min)}–${formatMoney(alert.budget_max)}`);
  else if (alert.budget_max !== null) items.push(`Up to ${formatMoney(alert.budget_max)}`);
  else if (alert.budget_min !== null) items.push(`From ${formatMoney(alert.budget_min)}`);
  if (alert.mileage_max !== null) items.push(`Under ${formatNumber(alert.mileage_max)} km`);
  if (alert.year_min !== null) items.push(`${alert.year_min} or newer`);
  return items;
}

async function AlertsContent() {
  const supabase = await createClient();
  const [alerts, customers] = await Promise.all([
    supabase.from("customer_alerts").select("*, customers(id, first_name, last_name)").order("created_at", { ascending: false }),
    supabase.from("customers").select("id, first_name, last_name").neq("status", "purchased").order("first_name"),
  ]);
  if (alerts.error) throw new Error(`Could not load alerts: ${alerts.error.message}`);
  if (customers.error) throw new Error(`Could not load customers: ${customers.error.message}`);

  const dialog = (
    <AlertDialog
      customers={customers.data.map((customer) => ({
        id: customer.id, name: `${customer.first_name} ${customer.last_name}`,
      }))}
    />
  );

  if (alerts.data.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="No alerts yet"
        description="Save what a customer is waiting for, and you are notified when a vehicle that fits arrives."
        action={dialog}
      />
    );
  }

  return (
    <>
      <div className="mb-4 flex justify-end">{dialog}</div>
      <ul className="flex flex-col gap-2">
        {alerts.data.map((alert) => {
          const name = `${alert.customers.first_name} ${alert.customers.last_name}`;
          return (
            <li key={alert.id} className="flex flex-col gap-2 rounded-lg border bg-card p-4 sm:flex-row sm:items-center sm:gap-4">
              <div className="min-w-0 flex-1">
                <Link href={`/customers/${alert.customers.id}`} className="font-medium hover:underline">{name}</Link>
                <div className="mt-1 flex flex-wrap gap-1">
                  {criteria(alert).map((item) => <Badge key={item} variant="outline">{item}</Badge>)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {alert.last_triggered_at ? `Last matched ${formatDate(alert.last_triggered_at)}` : `Waiting since ${formatDate(alert.created_at)}`}
                </p>
              </div>
              <AlertRowActions alertId={alert.id} isActive={alert.is_active} customerName={name} />
            </li>
          );
        })}
      </ul>
    </>
  );
}

export default function AlertsPage() {
  return (
    <>
      <PageHeader title="Alerts" description="What customers are waiting for. When a vehicle that fits arrives, you get a notification." />
      <Suspense fallback={<TableSkeleton />}>
        <AlertsContent />
      </Suspense>
    </>
  );
}
