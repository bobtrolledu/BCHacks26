import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Sparkles, Users } from "lucide-react";
import { LeadStageSelect } from "@/components/admin/lead-stage-select";
import { PageHeader } from "@/components/layout/page-header";
import { CsvImportDialog } from "@/components/shared/csv-import-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { TableSkeleton } from "@/components/shared/skeletons";
import { SearchFilter, SelectFilter } from "@/components/shared/url-filters";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CUSTOMER_PAGE_SIZE, customerFiltersSchema, listCustomers, listSalespeople } from "@/lib/db/customers";
import { formatRelative } from "@/lib/format";
import { LEAD_STAGES, LEAD_STAGE_LABELS } from "@/lib/leads";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };

type SearchParams = Record<string, string | string[] | undefined>;

async function Filters() {
  const salespeople = await listSalespeople(await createClient());
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <SearchFilter placeholder="Search name, email or phone" />
      <SelectFilter param="stage" label="Stage" options={LEAD_STAGES.map((stage) => ({ value: stage, label: LEAD_STAGE_LABELS[stage] }))} />
      <SelectFilter param="assigned" label="Salesperson" options={salespeople.map((user) => ({ value: user.id, label: user.full_name }))} />
    </div>
  );
}

async function CustomerTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const filters = customerFiltersSchema.parse(params);
  const { rows, total } = await listCustomers(await createClient(), filters);

  if (rows.length === 0) {
    return <EmptyState icon={Users} title="No customers match" description="Try a different search or clear a filter to see more customers." />;
  }

  return (
    <>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Customer</TableHead>
              <TableHead>Looking for</TableHead>
              <TableHead>Last contact</TableHead>
              <TableHead>Salesperson</TableHead>
              <TableHead>Stage</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((customer) => {
              const name = `${customer.first_name} ${customer.last_name}`;
              return (
                <TableRow key={customer.id}>
                  <TableCell>
                    <Link href={`/customers/${customer.id}`} className="font-medium hover:underline">{name}</Link>
                    <p className="text-xs text-muted-foreground">{customer.email ?? customer.phone ?? "No contact details"}</p>
                  </TableCell>
                  <TableCell className="max-w-md whitespace-normal text-sm">
                    <span className="line-clamp-2">{customer.customer_profiles?.summary ?? <span className="text-muted-foreground">Nothing stated yet</span>}</span>
                  </TableCell>
                  <TableCell>{formatRelative(customer.last_contacted_at)}</TableCell>
                  <TableCell>{customer.users?.full_name ?? "Unassigned"}</TableCell>
                  <TableCell><LeadStageSelect customerId={customer.id} stage={customer.lead_status} customerName={name} /></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <Pagination page={filters.page} pageSize={CUSTOMER_PAGE_SIZE} total={total} pathname="/customers" searchParams={params} />
    </>
  );
}

/** Every customer in one list: what they want, when they were last contacted, and their stage in the pipeline. */
export default function CustomersPage({ searchParams }: PageProps<"/customers">) {
  return (
    <>
      <PageHeader
        title="Customers"
        description="Everyone you are working with. Open a customer for their conversations and matching vehicles, or change their stage right here."
        actions={
          <div className="flex flex-wrap gap-2">
            <CsvImportDialog
              endpoint="/api/conversations/import"
              buttonLabel="Import conversations"
              title="Import conversations from CSV"
              description="Customers are matched by email. Each conversation is stored as-is and then analyzed."
              columns="customer_email, type (email|sms|call|note), direction (inbound|outbound|internal), occurred_at, subject, content"
            />
            <Button asChild>
              <Link href="/customers/search"><Sparkles className="size-4" aria-hidden /> Find by what they said</Link>
            </Button>
          </div>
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
