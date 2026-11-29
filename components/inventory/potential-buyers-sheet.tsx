"use client";

import Link from "next/link";
import { useState } from "react";
import { Users } from "lucide-react";
import { CreateOpportunityButton } from "@/components/customers/create-opportunity-button";
import { ScoreBadge, StatusBadge } from "@/components/shared/badges";
import { TableSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { apiRequest } from "@/lib/api/client";
import { formatRelative } from "@/lib/format";
import type { MatchRecord } from "@/lib/matching/run";
import { MatchDetails } from "./match-details";

type BuyerMatch = MatchRecord & { opportunity: { id: string; status: string } | null };

/** Side panel listing the customers who match one vehicle, with evidence. */
export function PotentialBuyersSheet({ vehicleId, vehicleLabel, count }: { vehicleId: string; vehicleLabel: string; count: number }) {
  const [matches, setMatches] = useState<BuyerMatch[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setError(null);
    const result = await apiRequest<{ matches: BuyerMatch[] }>("/api/matching/run", "POST", { vehicleId });
    if (result.ok) setMatches(result.data.matches);
    else setError(result.error);
  }

  if (count === 0) return <span className="text-xs text-muted-foreground">No buyers yet</span>;

  return (
    <Sheet onOpenChange={(open) => { if (open) void load(); else setMatches(null); }}>
      <SheetTrigger asChild>
        <Button variant="outline" size="sm" className="h-7 gap-1.5">
          <Users className="size-3.5" aria-hidden />
          {count} {count === 1 ? "buyer" : "buyers"}
        </Button>
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Potential buyers</SheetTitle>
          <SheetDescription>Customers whose stated preferences fit the {vehicleLabel}.</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-4 px-4 pb-6">
          {error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{error}</p>}
          {!matches && !error && <TableSkeleton rows={3} />}
          {matches?.length === 0 && <p className="text-sm text-muted-foreground">No customers match this vehicle right now.</p>}
          {matches?.map((match) => (
            <div key={match.customer.id} className="rounded-lg border p-4">
              <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <Link href={`/customers/${match.customer.id}`} className="font-medium hover:underline">{match.customer.name}</Link>
                  <p className="text-xs text-muted-foreground">
                    {match.customer.assignedTo ?? "Unassigned"} · Last contact {formatRelative(match.customer.lastContactedAt).toLowerCase()}
                  </p>
                </div>
                <ScoreBadge score={match.result.score} />
              </div>
              <MatchDetails result={match.result} />
              <div className="mt-3 flex justify-end">
                {match.opportunity
                  ? <StatusBadge value={match.opportunity.status} label={`Opportunity: ${match.opportunity.status}`} />
                  : <CreateOpportunityButton customerId={match.customer.id} vehicleId={vehicleId} onCreated={() => void load()} />}
              </div>
            </div>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
