import type { Metadata } from "next";
import { Suspense } from "react";
import { Workflow } from "lucide-react";
import { LeadBoard } from "@/components/board/lead-board";
import { OwnershipReviewNotice } from "@/components/board/ownership-review-notice";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { TableSkeleton } from "@/components/shared/skeletons";
import { SearchFilter } from "@/components/shared/url-filters";
import { leadFiltersSchema, listLeads } from "@/lib/db/leads";
import { listManagers, listOpenOwnershipReviews } from "@/lib/db/ownership";
import { formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Board" };

type SearchParams = Record<string, string | string[] | undefined>;

async function Reviews() {
  const supabase = await createClient();
  const reviews = await listOpenOwnershipReviews(supabase);
  if (reviews.length === 0) return null;
  return <OwnershipReviewNotice items={reviews} managers={await listManagers(supabase)} />;
}

async function Board({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const filters = leadFiltersSchema.parse(Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value])));
  const leads = await listLeads(await createClient(), filters);
  if (leads.length === 0) {
    return <EmptyState icon={Workflow} title={filters.q ? "No leads match that search" : "No leads yet"} description={filters.q ? "Clear the search to see every lead." : "Leads appear here as customers get in touch or sign up."} />;
  }
  return (
    <LeadBoard
      initialLeads={leads.map((lead) => ({
        id: lead.id, name: lead.name, stage: lead.stage, intent: lead.intent, interest: lead.interest,
        bestMatch: lead.matchedInventory.best, otherMatches: Math.max(lead.matchedInventory.count - 1, 0),
        nextAction: lead.nextAction, lastContactLabel: formatRelative(lead.lastContactedAt),
      }))}
    />
  );
}

/** The manager's home: every lead by pipeline stage. Drag a card to move it. */
export default function BoardPage({ searchParams }: PageProps<"/admin/board">) {
  return (
    <>
      <PageHeader title="Board" description="Every open lead by stage. Drag a card to move it; choose Sold on a card to take it off the board." />
      <Suspense fallback={null}>
        <Reviews />
      </Suspense>
      <div className="mb-4">
        <Suspense fallback={null}>
          <SearchFilter placeholder="Search by name" />
        </Suspense>
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </>
  );
}
