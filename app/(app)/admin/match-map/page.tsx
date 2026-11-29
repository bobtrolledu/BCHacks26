import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Link2 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { MatchFilters } from "@/components/insights/match-filters";
import { ConnectionsView } from "@/components/match-map/connections-view";
import { CustomerView } from "@/components/match-map/customer-view";
import { VectorView } from "@/components/match-map/vector-view";
import { EmptyState } from "@/components/shared/empty-state";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { getVectorMap, listMapCustomers } from "@/lib/matching/map-data";
import { getCustomerVehicleView, getDealershipMatches, matchFiltersSchema } from "@/lib/matching/service";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Match map" };

type SearchParams = Record<string, string | string[] | undefined>;
const firstValues = (raw: SearchParams) => Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));

const VIEWS = [
  { value: "customer", label: "Per customer" },
  { value: "all", label: "All matches" },
  { value: "vectors", label: "Vector map" },
] as const;
type View = (typeof VIEWS)[number]["value"];

function Tabs({ view, params }: { view: View; params: Record<string, string | undefined> }) {
  return (
    <nav aria-label="Match map views" className="flex gap-1 rounded-lg border bg-card p-1 sm:w-fit">
      {VIEWS.map((option) => {
        const next = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1] && entry[0] !== "sel"));
        next.set("view", option.value);
        return (
          <Link key={option.value} href={`/admin/match-map?${next.toString()}`} aria-current={view === option.value ? "page" : undefined}
            className={cn("flex-1 rounded-md px-3 py-1.5 text-center text-sm sm:flex-none", view === option.value ? "bg-primary text-primary-foreground" : "hover:bg-accent")}>
            {option.label}
          </Link>
        );
      })}
    </nav>
  );
}

async function MapContent({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = firstValues(await searchParams);
  const view: View = VIEWS.some((option) => option.value === params.view) ? params.view as View : "customer";
  const db = await createClient();
  const filters = matchFiltersSchema.parse(params);
  const { pairs, semanticUsed } = await getDealershipMatches(db, filters);
  const { customers, counts } = await listMapCustomers(db, pairs);

  const notice = !semanticUsed && (
    <p className="text-xs text-muted-foreground">Matched on stated facts only, because no embeddings have been generated yet.</p>
  );

  if (counts.openCustomers === 0 || counts.availableVehicles === 0) {
    return (
      <>
        <Tabs view={view} params={params} />
        <EmptyState icon={Link2} title={counts.availableVehicles === 0 ? "No vehicles in stock" : "No open customers"}
          description="The Match map shows open customers against available vehicles. Add some and their matches appear here." />
      </>
    );
  }

  if (view === "customer") {
    const selectedId = customers.some((customer) => customer.id === params.c) ? params.c! : customers[0].id;
    const selected = customers.find((customer) => customer.id === selectedId)!;
    const customerView = selected.statedAnything ? await getCustomerVehicleView(db, selectedId) : null;
    return (
      <>
        <Tabs view={view} params={params} />
        {notice}
        {!selected.statedAnything && (
          <p className="text-sm text-muted-foreground">{selected.name} has not said what they want yet, so nothing can be matched. Their conversations will fill this in.</p>
        )}
        <CustomerView customers={customers} selectedId={selectedId} view={customerView} customerName={customerView ? selected.name : null} />
      </>
    );
  }

  if (view === "all") {
    const matchedVehicles = new Set(pairs.map((pair) => pair.vehicle.id)).size;
    return (
      <>
        <Tabs view={view} params={params} />
        <MatchFilters />
        {notice}
        {pairs.length === 0 ? (
          <EmptyState icon={Link2} title="No matches with these filters"
            description="Matches appear when a customer's stated preferences fit a vehicle in stock. Clear a filter to see more." />
        ) : (
          <ConnectionsView pairs={pairs}
            noMatchCustomers={customers.filter((customer) => customer.matches === 0).length}
            noMatchVehicles={counts.availableVehicles - matchedVehicles} />
        )}
      </>
    );
  }

  const map = await getVectorMap(db);
  return (
    <>
      <Tabs view={view} params={params} />
      <VectorView map={map} pairs={pairs} />
    </>
  );
}

/** Who matches which vehicle, as a picture: one customer at a time, every match at once, or by meaning. */
export default function MatchMapPage({ searchParams }: PageProps<"/admin/match-map">) {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Match map"
        description="The same matches as Insights, drawn as connections. Pick a customer to see every vehicle against what they asked for, or see all matches at once."
      />
      <Suspense fallback={<CardGridSkeleton cards={3} />}>
        <MapContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
