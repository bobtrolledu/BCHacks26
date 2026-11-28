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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
    ...alert.features,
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
    supabase.from("customers").select("id, first_name, last_name, contact_consent").neq("status", "purchased").order("first_name"),
  ]);
  if (alerts.error) throw new Error(`Could not load alerts: ${alerts.error.message}`);
  if (customers.error) throw new Error(`Could not load customers: ${customers.error.message}`);

  const dialog = (
    <AlertDialog
      customers={customers.data.map((customer) => ({
        id: customer.id, name: `${customer.first_name} ${customer.last_name}`, hasConsent: customer.contact_consent,
      }))}
    />
  );

  if (alerts.data.length === 0) {
    return (
      <EmptyState
        icon={Bell}
        title="No alerts yet"
        description="Save what a customer is looking for, and their salesperson is notified when matching inventory arrives."
        action={dialog}
      />
    );
  }

  return (
    <>
      <div className="mb-4 flex justify-end">{dialog}</div>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Watching for</TableHead>
              <TableHead>Frequency</TableHead>
              <TableHead>Notifies</TableHead>
              <TableHead>Created</TableHead>
              <TableHead className="text-right">Active</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {alerts.data.map((alert) => {
              const name = `${alert.customers.first_name} ${alert.customers.last_name}`;
              return (
                <TableRow key={alert.id}>
                  <TableCell>
                    <Link href={`/customers/${alert.customers.id}`} className="font-medium hover:underline">{name}</Link>
                  </TableCell>
                  <TableCell>
                    <div className="flex max-w-md flex-wrap gap-1">
                      {criteria(alert).map((item) => <Badge key={item} variant="outline">{item}</Badge>)}
                    </div>
                  </TableCell>
                  <TableCell>{humanize(alert.frequency)}</TableCell>
                  <TableCell>{alert.notify_customer ? "Salesperson and customer" : "Salesperson"}</TableCell>
                  <TableCell>{formatDate(alert.created_at)}</TableCell>
                  <TableCell>
                    <AlertRowActions alertId={alert.id} isActive={alert.is_active} customerName={name} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </>
  );
}

export default function AlertsPage() {
  return (
    <>
      <PageHeader title="Customer alerts" description="Standing requests. Record what a customer is waiting for, and their salesperson is notified when a matching vehicle arrives." />
      <Suspense fallback={<TableSkeleton />}>
        <AlertsContent />
      </Suspense>
    </>
  );
}
