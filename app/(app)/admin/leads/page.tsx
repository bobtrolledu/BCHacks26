import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Workflow } from "lucide-react";
import { LeadStageSelect } from "@/components/admin/lead-stage-select";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/shared/badges";
import { EmptyState } from "@/components/shared/empty-state";
import { TableSkeleton } from "@/components/shared/skeletons";
import { SearchFilter, SelectFilter } from "@/components/shared/url-filters";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listSalespeople } from "@/lib/db/customers";
import { leadFiltersSchema, listLeads, type LeadRow } from "@/lib/db/leads";
import { formatRelative } from "@/lib/format";
import { LEAD_STAGE_LABELS, LEAD_STAGES } from "@/lib/leads";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Leads" };

type SearchParams = Record<string, string | string[] | undefined>;

function MatchedInventory({ lead }: { lead: LeadRow }) {
  if (lead.matchedInventory.count === 0) return <span className="text-muted-foreground">None yet</span>;
  return (
    <>
      {lead.matchedInventory.best}
      {lead.matchedInventory.count > 1 && <span className="text-muted-foreground"> +{lead.matchedInventory.count - 1} more</span>}
    </>
  );
}

function LeadsTable({ leads }: { leads: LeadRow[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Customer</TableHead>
            <TableHead>Original vehicle interest</TableHead>
            <TableHead>Intent</TableHead>
            <TableHead>Last contact</TableHead>
            <TableHead>Matched inventory</TableHead>
            <TableHead>Salesperson</TableHead>
            <TableHead>Next action</TableHead>
            <TableHead>Stage</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {leads.map((lead) => (
            <TableRow key={lead.id}>
              <TableCell><Link href={`/customers/${lead.id}`} className="font-medium hover:underline">{lead.name}</Link></TableCell>
              <TableCell className="max-w-xs whitespace-normal text-xs">{lead.interest}</TableCell>
              <TableCell><StatusBadge value={lead.intent} /></TableCell>
              <TableCell>{formatRelative(lead.lastContactedAt)}</TableCell>
              <TableCell className="max-w-44 whitespace-normal text-xs"><MatchedInventory lead={lead} /></TableCell>
              <TableCell>{lead.salesperson ?? "Unassigned"}</TableCell>
              <TableCell className="max-w-44 whitespace-normal text-xs">{lead.nextAction ?? <span className="text-muted-foreground">None scheduled</span>}</TableCell>
              <TableCell><LeadStageSelect customerId={lead.id} stage={lead.stage} customerName={lead.name} /></TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function LeadsBoard({ leads }: { leads: LeadRow[] }) {
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {LEAD_STAGES.map((stage) => {
        const column = leads.filter((lead) => lead.stage === stage);
        return (
          <section key={stage} aria-label={LEAD_STAGE_LABELS[stage]} className="flex w-72 shrink-0 flex-col rounded-lg bg-muted/50 p-2">
            <h2 className="flex items-center justify-between px-2 py-1.5 text-sm font-medium">
              {LEAD_STAGE_LABELS[stage]}
              <span className="rounded-full bg-background px-2 text-xs tabular-nums text-muted-foreground">{column.length}</span>
            </h2>
            <ul className="flex flex-col gap-2">
              {column.length === 0 && <li className="px-2 py-4 text-center text-xs text-muted-foreground">No leads</li>}
              {column.map((lead) => (
                <li key={lead.id} className="flex flex-col gap-2 rounded-md border bg-background p-3">
                  <div className="flex items-start justify-between gap-2">
                    <Link href={`/customers/${lead.id}`} className="text-sm font-medium hover:underline">{lead.name}</Link>
                    <StatusBadge value={lead.intent} />
                  </div>
                  <p className="line-clamp-3 text-xs text-muted-foreground">{lead.interest}</p>
                  <dl className="text-xs">
                    <div className="flex gap-1"><dt className="text-muted-foreground">Match:</dt><dd><MatchedInventory lead={lead} /></dd></div>
                    <div className="flex gap-1"><dt className="text-muted-foreground">Next:</dt><dd>{lead.nextAction ?? "None scheduled"}</dd></div>
                    <div className="flex gap-1"><dt className="text-muted-foreground">Contact:</dt><dd>{formatRelative(lead.lastContactedAt)} · {lead.salesperson ?? "Unassigned"}</dd></div>
                  </dl>
                  <LeadStageSelect customerId={lead.id} stage={lead.stage} customerName={lead.name} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

async function LeadsContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const filters = leadFiltersSchema.parse(params);
  const supabase = await createClient();
  const [leads, salespeople] = await Promise.all([listLeads(supabase, filters), listSalespeople(supabase)]);

  const viewHref = (view: "table" | "board") => {
    const next = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1]) && entry[0] !== "view"));
    if (view === "board") next.set("view", "board");
    const query = next.toString();
    return query ? `/admin/leads?${query}` : "/admin/leads";
  };

  return (
    <>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchFilter placeholder="Search by name" />
        <SelectFilter param="stage" label="Stage" options={LEAD_STAGES.map((stage) => ({ value: stage, label: LEAD_STAGE_LABELS[stage] }))} />
        <SelectFilter param="assigned" label="Salesperson" options={salespeople.map((user) => ({ value: user.id, label: user.full_name }))} />
        <div className="flex gap-1 sm:ml-auto" role="group" aria-label="View">
          <Button asChild size="sm" variant={filters.view === "table" ? "default" : "outline"}><Link href={viewHref("table")}>Table</Link></Button>
          <Button asChild size="sm" variant={filters.view === "board" ? "default" : "outline"}><Link href={viewHref("board")}>Board</Link></Button>
        </div>
      </div>
      {leads.length === 0
        ? <EmptyState icon={Workflow} title="No leads match these filters" description="Clear a filter to see more leads." />
        : filters.view === "board" ? <LeadsBoard leads={leads} /> : <LeadsTable leads={leads} />}
    </>
  );
}

export default function LeadsPage({ searchParams }: PageProps<"/admin/leads">) {
  return (
    <>
      <PageHeader title="Lead management" description="The sales pipeline. See every lead by stage and who owns it; change a stage to move a lead along." />
      <Suspense fallback={<TableSkeleton />}>
        <LeadsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}
