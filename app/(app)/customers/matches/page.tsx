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

export const metadata: Metadata = { title: "Matches" };

const PAGE_SIZE = 15;
const filtersSchema = z.object({
  status: z.enum(["new", "contacted", "interested", "dismissed", "won", "lost"]).optional().catch(undefined),
  assigned: z.uuid().optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
});

type SearchParams = Record<string, string | string[] | undefined>;

async function Filters() {
  const supabase = await createClient();
  const salespeople = await listSalespeople(supabase);
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row">
      <SelectFilter param="status" label="Status" options={[
        { value: "new", label: "New" }, { value: "contacted", label: "Contacted" }, { value: "interested", label: "Interested" },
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
  if (filters.status) query = query.eq("status", filters.status);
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
        title="No matches found"
        description="Matches appear when a customer's stated preferences fit a vehicle in inventory."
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
              <TableHead>Recommended vehicle</TableHead>
              <TableHead>Score</TableHead>
              <TableHead>Why it matches</TableHead>
              <TableHead>Last contact</TableHead>
              <TableHead>Salesperson</TableHead>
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
                </TableCell>
                <TableCell>
                  <p className="font-medium">
                    {opportunity.vehicles.year} {opportunity.vehicles.make} {opportunity.vehicles.model}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {opportunity.vehicles.trim} · {formatMoney(opportunity.vehicles.price)}
                  </p>
                </TableCell>
                <TableCell><ScoreBadge score={opportunity.score} /></TableCell>
                <TableCell className="max-w-sm whitespace-normal">
                  <ul className="list-disc space-y-0.5 pl-4 text-xs">
                    {opportunity.reasons.slice(0, 3).map((reason) => <li key={reason}>{reason}</li>)}
                  </ul>
                  {opportunity.reasons.length > 3 && (
                    <Link href={`/customers/${opportunity.customers.id}`} className="mt-1 inline-block text-xs underline">
                      {opportunity.reasons.length - 3} more with evidence
                    </Link>
                  )}
                </TableCell>
                <TableCell>{formatRelative(opportunity.customers.last_contacted_at)}</TableCell>
                <TableCell>{opportunity.users?.full_name ?? "Unassigned"}</TableCell>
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
        title="Vehicle matches"
        description="Your follow-up list. Each row is a customer who fits a vehicle in stock, with the reasons; contact them and update the status."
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
