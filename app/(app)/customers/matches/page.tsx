import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Link2 } from "lucide-react";
import { z } from "zod";
import { FindMatchesButton } from "@/components/customers/find-matches-button";
import { OpportunityStatusSelect } from "@/components/customers/opportunity-status-select";
import { PageHeader } from "@/components/layout/page-header";
import { ScoreBadge } from "@/components/shared/badges";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { TableSkeleton } from "@/components/shared/skeletons";
import { SelectFilter } from "@/components/shared/url-filters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listSalespeople } from "@/lib/db/customers";
import { formatMoney, formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Follow-ups" };

const PAGE_SIZE = 15;
const OPEN_STATUSES = ["new", "contacted", "interested"] as const;
const filtersSchema = z.object({
  // "open" is the default view: everything still worth a call.
  status: z.enum(["open", "new", "contacted", "interested", "dismissed", "won", "lost"]).catch("open"),
  assigned: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
});

type SearchParams = Record<string, string | string[] | undefined>;

async function Filters() {
  const supabase = await createClient();
  const salespeople = await listSalespeople(supabase);
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row">
      <SelectFilter param="status" label="Showing" allLabel="open" options={[
        { value: "new", label: "Not contacted yet" }, { value: "contacted", label: "Contacted" }, { value: "interested", label: "Interested" },
        { value: "won", label: "Won" }, { value: "lost", label: "Lost" }, { value: "dismissed", label: "Dismissed" },
      ]} />
      <SelectFilter param="assigned" label="Salesperson" options={salespeople.map((user) => ({ value: user.id, label: user.full_name }))} />
    </div>
  );
}

async function MatchesTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const filters = filtersSchema.parse(params);

  const supabase = await createClient();
  let query = supabase
    .from("opportunities")
    .select(
      "id, score, status, reasons, customers(id, first_name, last_name, last_contacted_at), vehicles(year, make, model, trim, price), users(full_name)",
      { count: "exact" },
    );
  query = filters.status === "open" ? query.in("status", OPEN_STATUSES) : query.eq("status", filters.status);
  if (filters.assigned) query = query.eq("assigned_user_id", filters.assigned);

  const from = (filters.page - 1) * PAGE_SIZE;
  const { data, count, error } = await query
    .order("score", { ascending: false })
    .order("id")
    .range(from, from + PAGE_SIZE - 1);
  if (error) throw new Error(`Could not load matches: ${error.message}`);

  if (data.length === 0) {
    return (
      <EmptyState
        icon={Link2}
        title="Nothing to follow up"
        description="Follow-ups appear when a customer's stated preferences fit a vehicle in stock."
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
              <TableHead>Vehicle</TableHead>
              <TableHead>Why it fits</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((opportunity) => (
              <TableRow key={opportunity.id}>
                <TableCell>
                  <Link href={`/customers/${opportunity.customers.id}`} className="font-medium hover:underline">
                    {opportunity.customers.first_name} {opportunity.customers.last_name}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    Last contact {formatRelative(opportunity.customers.last_contacted_at).toLowerCase()} · {opportunity.users?.full_name ?? "Unassigned"}
                  </p>
                </TableCell>
                <TableCell>
                  <p className="font-medium">
                    {opportunity.vehicles.year} {opportunity.vehicles.make} {opportunity.vehicles.model}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {opportunity.vehicles.trim} · {formatMoney(opportunity.vehicles.price)}
                  </p>
                </TableCell>
                <TableCell className="max-w-md whitespace-normal">
                  <div className="flex items-start gap-3">
                    <ScoreBadge score={opportunity.score} />
                    <ul className="list-disc space-y-0.5 pl-4 text-xs">
                      {opportunity.reasons.slice(0, 2).map((reason) => <li key={reason}>{reason}</li>)}
                    </ul>
                  </div>
                </TableCell>
                <TableCell><OpportunityStatusSelect opportunityId={opportunity.id} status={opportunity.status} /></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <Pagination page={filters.page} pageSize={PAGE_SIZE} total={count ?? 0} pathname="/customers/matches" searchParams={params} />
    </>
  );
}

export default function MatchesPage({ searchParams }: PageProps<"/customers/matches">) {
  return (
    <>
      <PageHeader
        title="Follow-ups"
        description="Who to contact, about which vehicle, and why. Best fit first. Update the status once you have reached out."
        actions={<FindMatchesButton />}
      />
      <Suspense fallback={<TableSkeleton rows={1} />}>
        <Filters />
      </Suspense>
      <Suspense fallback={<TableSkeleton />}>
        <MatchesTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}
