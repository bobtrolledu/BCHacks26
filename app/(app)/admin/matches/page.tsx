import type { Metadata } from "next";
import { Suspense } from "react";
import { Sparkles } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { LiveIndicator } from "@/components/matches/live-indicator";
import { MatchEventCard } from "@/components/matches/match-event-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { SelectFilter } from "@/components/shared/url-filters";
import { requireUser } from "@/lib/auth/session";
import { MATCH_EVENT_PAGE_SIZE, getMatchFeedSeenAt, listMatchEvents, matchEventFiltersSchema } from "@/lib/db/match-events";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "New matches" };

type SearchParams = Record<string, string | string[] | undefined>;

async function Feed({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const filters = matchEventFiltersSchema.parse(params);
  const user = await requireUser();
  const supabase = await createClient();
  // Read before the page marks the feed as seen (on leaving), so everything newer than the last visit stays highlighted.
  const seenAt = await getMatchFeedSeenAt(supabase, user.id);
  const events = await listMatchEvents(supabase, filters, seenAt);

  return (
    <>
      {events.rows.length === 0 ? (
        <EmptyState
          icon={Sparkles}
          title={filters.trigger || filters.tier || filters.unseen ? "No matches with these filters" : "No matches yet"}
          description="Matches appear here the moment they are found: when a vehicle is added to inventory, or when a customer signs up or changes what they want."
        />
      ) : (
        <ul className="flex flex-col gap-4">
          {events.rows.map((event) => (
            <li key={event.id}>
              <MatchEventCard event={event} isNew={seenAt === null || event.created_at > seenAt} />
            </li>
          ))}
        </ul>
      )}
      <Pagination page={filters.page} pageSize={MATCH_EVENT_PAGE_SIZE} total={events.total} pathname="/admin/matches" searchParams={params} />
    </>
  );
}

export default function MatchesPage({ searchParams }: PageProps<"/admin/matches">) {
  return (
    <>
      <PageHeader
        title="New matches"
        description="Every customer and vehicle match as it is found, newest first: a car arriving for a waiting buyer, or a new buyer who fits a car in stock."
      />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <Suspense fallback={null}>
          <SelectFilter param="trigger" label="Cause" options={[
            { value: "vehicle_added", label: "Vehicle arrived" },
            { value: "customer_signed_up", label: "New customer" },
            { value: "preferences_updated", label: "Customer updated wants" },
          ]} />
          <SelectFilter param="tier" label="Fit" allLabel="good or better" options={[
            { value: "strong", label: "Strong matches" }, { value: "good", label: "Good matches" },
          ]} />
          <SelectFilter param="unseen" label="Show" options={[{ value: "1", label: "New since my last visit" }]} />
        </Suspense>
        <div className="sm:ml-auto"><LiveIndicator /></div>
      </div>
      <div className="flex flex-col gap-4">
        <Suspense fallback={<CardGridSkeleton cards={3} />}>
          <Feed searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}
