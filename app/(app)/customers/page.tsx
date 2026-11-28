import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/shared/badges";
import { CsvImportDialog } from "@/components/shared/csv-import-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { TableSkeleton } from "@/components/shared/skeletons";
import { SearchFilter, SelectFilter } from "@/components/shared/url-filters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CUSTOMER_PAGE_SIZE, customerFiltersSchema, listCustomers, listSalespeople } from "@/lib/db/customers";
import { formatMoney, formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };

type SearchParams = Record<string, string | string[] | undefined>;

function firstValues(params: SearchParams): Record<string, string | undefined> {
  return Object.fromEntries(Object.entries(params).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
}

async function Filters() {
  const supabase = await createClient();
  const salespeople = await listSalespeople(supabase);
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <SearchFilter placeholder="Search name, email or phone" />
      <SelectFilter param="status" label="Status" options={[
        { value: "active", label: "Active" }, { value: "dormant", label: "Dormant" },
        { value: "purchased", label: "Purchased" }, { value: "lost", label: "Lost" },
      ]} />
      <SelectFilter param="intent" label="Intent" options={[
        { value: "high", label: "High intent" }, { value: "medium", label: "Medium intent" }, { value: "low", label: "Low intent" },
      ]} />
      <SelectFilter param="budget" label="Budget" options={[
        { value: "under40", label: "Under $40k" }, { value: "40to60", label: "$40k–$60k" },
        { value: "60to100", label: "$60k–$100k" }, { value: "over100", label: "Over $100k" },
      ]} />
      <SelectFilter param="contact" label="Last contact" options={[
        { value: "7", label: "Within 7 days" }, { value: "30", label: "Within 30 days" }, { value: "60plus", label: "Over 60 days ago" },
      ]} />
      <SelectFilter param="assigned" label="Salesperson" options={salespeople.map((user) => ({ value: user.id, label: user.full_name }))} />
    </div>
  );
}

async function CustomerTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = firstValues(await searchParams);
  const filters = customerFiltersSchema.parse(params);
  const supabase = await createClient();
  const { rows, total } = await listCustomers(supabase, filters);

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={Users}
        title="No customers match these filters"
        description="Try a different search or clear a filter to see more customers."
      />
    );
  }

  return (
    <>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Intent</TableHead>
              <TableHead className="text-right">Budget</TableHead>
              <TableHead>Salesperson</TableHead>
              <TableHead>Last contacted</TableHead>
              <TableHead className="text-right">Matches</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((customer) => (
              <TableRow key={customer.id}>
                <TableCell>
                  <Link href={`/customers/${customer.id}`} className="font-medium hover:underline">
                    {customer.first_name} {customer.last_name}
                  </Link>
                  <p className="text-xs text-muted-foreground">{customer.email ?? customer.phone ?? "No contact details"}</p>
                </TableCell>
                <TableCell><StatusBadge value={customer.status} /></TableCell>
                <TableCell><StatusBadge value={customer.customer_profiles?.purchase_intent} /></TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(customer.customer_profiles?.budget_max)}</TableCell>
                <TableCell>{customer.users?.full_name ?? "Unassigned"}</TableCell>
                <TableCell>{formatRelative(customer.last_contacted_at)}</TableCell>
                <TableCell className="text-right tabular-nums">{customer.opportunities[0]?.count ?? 0}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination page={filters.page} pageSize={CUSTOMER_PAGE_SIZE} total={total} pathname="/customers" searchParams={params} />
    </>
  );
}

export default function CustomersPage({ searchParams }: PageProps<"/customers">) {
  return (
    <>
      <PageHeader
        title="Customers"
        description="Find any customer and see where they stand. Open one for their conversations, stated preferences and matching vehicles."
        actions={
          <CsvImportDialog
            endpoint="/api/conversations/import"
            buttonLabel="Import conversations"
            title="Import conversations from CSV"
            description="Customers are matched by email. Each conversation is stored as-is and then analyzed."
            columns="customer_email, type (email|sms|call|note), direction (inbound|outbound|internal), occurred_at, subject, content"
          />
        }
      />
      <Suspense fallback={<TableSkeleton rows={1} />}>
        <Filters />
      </Suspense>
      <Suspense fallback={<TableSkeleton />}>
        <CustomerTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}
