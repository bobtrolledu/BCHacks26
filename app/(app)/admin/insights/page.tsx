import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Bookmark, Link2, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { InsightQueryPanel } from "@/components/insights/insight-query-panel";
import { MatchCard } from "@/components/insights/match-card";
import { SavedInsightActions } from "@/components/insights/saved-insight-actions";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { SearchFilter, SelectFilter } from "@/components/shared/url-filters";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatRelative } from "@/lib/format";
import { MATCH_CARD_PAGE_SIZE, listMatchCards, matchCardFiltersSchema } from "@/lib/insights/match-cards";
import type { InsightResult } from "@/lib/insights/types";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Insights" };

type SearchParams = Record<string, string | string[] | undefined>;
const firstValues = (raw: SearchParams) => Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));

function Filters() {
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <div className="col-span-2 sm:contents"><SearchFilter param="customer" placeholder="Search customers" /></div>
      <div className="col-span-2 sm:contents"><SearchFilter param="vehicle" placeholder="Search vehicles" /></div>
      <SelectFilter param="focus" label="Focus" allLabel="everything" options={[
        { value: "aging", label: "Aging stock (60+ days)" }, { value: "ready", label: "Ready to buy, not contacted" },
      ]} />
      <SelectFilter param="show" label="Show" allLabel="all matches" options={[
        { value: "new", label: "Not acted on yet" }, { value: "open", label: "Open opportunities" },
      ]} />
      <SelectFilter param="relevance" label="Fit" allLabel="good or better" options={[{ value: "strong", label: "Strong only (80+)" }]} />
      <SelectFilter param="budget" label="Budget" allLabel="any" options={[{ value: "within", label: "Within their budget" }]} />
    </div>
  );
}

async function Cards({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = firstValues(await searchParams);
  // Nothing is shown until the manager asks something; the answer decides which cards appear.
  if (!params.question) {
    return (
      <EmptyState
        icon={Sparkles}
        title="Ask a question to see matches"
        description="Ask about your customers and inventory above, or pick an example. The answer appears here as cards you can act on."
      />
    );
  }
  const filters = matchCardFiltersSchema.parse(params);
  const { cards, total } = await listMatchCards(await createClient(), filters);
  if (cards.length === 0) {
    return (
      <EmptyState
        icon={Link2}
        title="No matches with these filters"
        description="Matches appear when a customer's stated preferences fit a vehicle in stock. Clear a filter or the question to see more."
      />
    );
  }
  return (
    <>
      <Filters />
      <p className="text-sm text-muted-foreground">{total} {total === 1 ? "match" : "matches"}, best fit first</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => <MatchCard key={`${card.customer.id}:${card.vehicle.id}`} card={card} />)}
      </div>
      <Pagination page={filters.page} pageSize={MATCH_CARD_PAGE_SIZE} total={total} pathname="/admin/insights" searchParams={params} />
    </>
  );
}

async function SavedQuestions() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("insights").select("id, title, frequency, last_run_at, result")
    .eq("is_saved", true).order("created_at", { ascending: false });
  if (error) throw new Error(`Could not load saved questions: ${error.message}`);

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button variant="outline"><Bookmark className="size-4" aria-hidden /> Saved questions ({data.length})</Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Saved questions</SheetTitle>
          <SheetDescription>Questions you asked and kept. Each re-runs on its schedule.</SheetDescription>
        </SheetHeader>
        <ul className="flex flex-col gap-3 px-4 pb-4">
          {data.length === 0 && <li className="text-sm text-muted-foreground">Ask a question and choose “Save question” to keep it here.</li>}
          {data.map((insight) => {
            const result = insight.result as unknown as InsightResult;
            const target = new URLSearchParams({ question: insight.title });
            if (result.customers.length > 0) target.set("ids", result.customers.map((customer) => customer.id).join(","));
            else target.set("vehicles", result.vehicles.map((vehicle) => vehicle.id).join(",") || "none");
            return (
              <li key={insight.id} className="flex flex-col gap-2 rounded-md border p-3">
                <Link href={`/admin/insights?${target.toString()}`} className="text-sm font-medium hover:underline">{insight.title}</Link>
                <p className="text-xs text-muted-foreground">Last run {formatRelative(insight.last_run_at).toLowerCase()}</p>
                <SavedInsightActions insightId={insight.id} frequency={insight.frequency} title={insight.title} />
              </li>
            );
          })}
        </ul>
      </SheetContent>
    </Sheet>
  );
}

/** Every customer–vehicle match worth acting on, as cards. Each card opens or creates the opportunity. */
export default function InsightsPage({ searchParams }: PageProps<"/admin/insights">) {
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Insights"
        description="Ask about your customers and inventory. The answer shows who fits which vehicle in stock; open the opportunity, or create one in a click."
        actions={<Suspense fallback={null}><SavedQuestions /></Suspense>}
      />
      <Suspense fallback={null}>
        <InsightQueryPanel />
      </Suspense>
      <Suspense fallback={<CardGridSkeleton cards={6} />}>
        <Cards searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
