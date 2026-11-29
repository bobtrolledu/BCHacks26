"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { OpportunityAction } from "@/components/insights/opportunity-action";
import { MatchDetails } from "@/components/inventory/match-details";
import { StatusBadge, TierBadge } from "@/components/shared/badges";
import { Button } from "@/components/ui/button";
import { formatMoney } from "@/lib/format";
import type { MatchPair } from "@/lib/matching/service";

export type Selection =
  | { kind: "customer"; id: string }
  | { kind: "vehicle"; id: string }
  | { kind: "pair"; customerId: string; vehicleId: string }
  | null;

export const pairKey = (pair: Pick<MatchPair, "customer" | "vehicle">) => `${pair.customer.id}:${pair.vehicle.id}`;

/** Where a vehicle "opens": Inventory, filtered to its stock number. */
export const vehicleHref = (vehicle: MatchPair["vehicle"]) =>
  `/admin/inventory?q=${encodeURIComponent(vehicle.stockNumber ?? vehicle.label)}`;

function PairRow({ pair, onSelect, showCustomer }: { pair: MatchPair; onSelect: (selection: Selection) => void; showCustomer: boolean }) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect({ kind: "pair", customerId: pair.customer.id, vehicleId: pair.vehicle.id })}
        className="flex w-full flex-col gap-1 rounded-md border p-2 text-left text-sm hover:border-primary/60 focus-visible:outline-2 focus-visible:outline-ring"
      >
        <span className="flex items-center justify-between gap-2">
          <span className="font-medium">{showCustomer ? pair.customer.name : pair.vehicle.label}</span>
          <TierBadge tier={pair.tier} />
        </span>
        <span className="text-xs text-muted-foreground">{pair.summary}</span>
      </button>
    </li>
  );
}

/**
 * The side panel for whatever is selected on the Match map: a customer's
 * matches, a vehicle's buyers, or one match with its full explanation and the
 * same opportunity action as Insights.
 */
export function SelectionPanel({ selection, pairs, onSelect, emptyHint }: {
  selection: Selection;
  pairs: MatchPair[];
  onSelect: (selection: Selection) => void;
  emptyHint: string;
}) {
  if (!selection) {
    return <p className="text-sm text-muted-foreground">{emptyHint}</p>;
  }

  const close = (
    <Button size="sm" variant="ghost" onClick={() => onSelect(null)} aria-label="Clear selection" className="-mr-2">
      <X className="size-4" aria-hidden />
    </Button>
  );

  if (selection.kind === "pair") {
    const pair = pairs.find((item) => item.customer.id === selection.customerId && item.vehicle.id === selection.vehicleId);
    if (!pair) return <p className="text-sm text-muted-foreground">This match is not in the current view.</p>;
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Link href={`/customers/${pair.customer.id}`} className="font-medium hover:underline">{pair.customer.name}</Link>
            <p className="text-sm">
              <Link href={vehicleHref(pair.vehicle)} className="hover:underline">{pair.vehicle.label}</Link>
              <span className="text-muted-foreground"> · {formatMoney(pair.vehicle.price)}</span>
            </p>
          </div>
          {close}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TierBadge tier={pair.tier} />
          {pair.opportunity && <StatusBadge value={pair.opportunity.status} />}
        </div>
        <p className="text-sm">{pair.summary}</p>
        <MatchDetails result={pair.result} />
        <OpportunityAction
          customerId={pair.customer.id} vehicleId={pair.vehicle.id} customerName={pair.customer.name}
          vehicleLabel={pair.vehicle.label} opportunity={pair.opportunity} details={<MatchDetails result={pair.result} />}
        />
      </div>
    );
  }

  const isCustomer = selection.kind === "customer";
  const related = pairs.filter((pair) => (isCustomer ? pair.customer.id : pair.vehicle.id) === selection.id);
  const first = related[0];
  const title = first ? (isCustomer ? first.customer.name : first.vehicle.label) : null;
  const href = first ? (isCustomer ? `/customers/${first.customer.id}` : vehicleHref(first.vehicle)) : null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          {title && href ? <Link href={href} className="font-medium hover:underline">{title}</Link> : <p className="font-medium">Nothing selected</p>}
          <p className="text-xs text-muted-foreground">
            {related.length === 0
              ? isCustomer ? "No vehicle in stock fits this customer." : "No customer's stated preferences fit this vehicle."
              : `${related.length} ${related.length === 1 ? "match" : "matches"}. Choose one for the full explanation.`}
          </p>
        </div>
        {close}
      </div>
      <ul className="flex flex-col gap-2">
        {related.map((pair) => <PairRow key={pairKey(pair)} pair={pair} onSelect={onSelect} showCustomer={!isCustomer} />)}
      </ul>
    </div>
  );
}
