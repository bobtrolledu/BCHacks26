"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import type { MatchPair } from "@/lib/matching/service";
import { cn } from "@/lib/utils";
import { SelectionPanel, pairKey, type Selection } from "./selection-panel";
import { isHighlighted, useSelection } from "./use-selection";

const ROW = 44;
const WIDTH = 720;
const LABEL = 230;
const STEP = 12;
const MAX_LABEL = 30;

const short = (text: string) => (text.length > MAX_LABEL ? `${text.slice(0, MAX_LABEL - 1)}…` : text);

function Node({ x, y, label, sub, anchor, highlighted, selected, onSelect }: {
  x: number; y: number; label: string; sub: string; anchor: "start" | "end";
  highlighted: boolean; selected: boolean; onSelect: () => void;
}) {
  return (
    <g
      role="button" tabIndex={0} aria-pressed={selected} aria-label={`${label}, ${sub}`}
      onClick={onSelect}
      onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onSelect(); } }}
      className={cn("cursor-pointer outline-none transition-opacity focus-visible:[&>rect]:stroke-ring", !highlighted && "opacity-25")}
    >
      <title>{label}</title>
      <rect x={anchor === "start" ? x : x - LABEL} y={y - 17} width={LABEL} height={34} rx={6}
        className={cn("fill-card stroke-border", selected && "stroke-primary")} strokeWidth={selected ? 2 : 1} />
      <text x={anchor === "start" ? x + 10 : x - 10} y={y - 2} textAnchor={anchor} className="fill-foreground text-[12px] font-medium">{short(label)}</text>
      <text x={anchor === "start" ? x + 10 : x - 10} y={y + 11} textAnchor={anchor} className="fill-muted-foreground text-[10px]">{sub}</text>
    </g>
  );
}

/**
 * All matches: customers on the left, available vehicles on the right, a line
 * for every match from the shared matching service. Shows a readable number at
 * a time; vehicles are ordered by the customers they connect to, so lines cross
 * as little as possible.
 */
export function ConnectionsView({ pairs, noMatchCustomers, noMatchVehicles }: {
  pairs: MatchPair[];
  noMatchCustomers: number;
  noMatchVehicles: number;
}) {
  const [selection, select] = useSelection();
  const [limit, setLimit] = useState(STEP);
  const [focus, setFocus] = useState<Selection>(null);

  const layout = useMemo(() => {
    const visiblePairs = focus?.kind === "customer" ? pairs.filter((pair) => pair.customer.id === focus.id)
      : focus?.kind === "vehicle" ? pairs.filter((pair) => pair.vehicle.id === focus.id) : pairs;

    // Customers with the most strong matches first.
    const byCustomer = new Map<string, { id: string; name: string; strong: number; total: number }>();
    for (const pair of visiblePairs) {
      const entry = byCustomer.get(pair.customer.id) ?? { id: pair.customer.id, name: pair.customer.name, strong: 0, total: 0 };
      entry.total += 1;
      if (pair.tier === "strong") entry.strong += 1;
      byCustomer.set(pair.customer.id, entry);
    }
    const allCustomers = [...byCustomer.values()].sort((a, b) => b.strong - a.strong || b.total - a.total || a.name.localeCompare(b.name));
    const customers = allCustomers.slice(0, limit);
    const customerIndex = new Map(customers.map((customer, index) => [customer.id, index]));

    // Vehicles linked to the shown customers, the most-linked first, then ordered by where their customers sit.
    const byVehicle = new Map<string, { vehicle: MatchPair["vehicle"]; positions: number[] }>();
    for (const pair of visiblePairs) {
      const index = customerIndex.get(pair.customer.id);
      if (index === undefined) continue;
      const entry = byVehicle.get(pair.vehicle.id) ?? { vehicle: pair.vehicle, positions: [] };
      entry.positions.push(index);
      byVehicle.set(pair.vehicle.id, entry);
    }
    const allVehicles = [...new Set(visiblePairs.map((pair) => pair.vehicle.id))];
    const vehicles = [...byVehicle.values()]
      .sort((a, b) => b.positions.length - a.positions.length)
      .slice(0, limit)
      .sort((a, b) => a.positions.reduce((s, v) => s + v, 0) / a.positions.length - b.positions.reduce((s, v) => s + v, 0) / b.positions.length);
    const vehicleIndex = new Map(vehicles.map((entry, index) => [entry.vehicle.id, index]));
    const lines = visiblePairs.filter((pair) => customerIndex.has(pair.customer.id) && vehicleIndex.has(pair.vehicle.id));

    return {
      customers, vehicles, lines, customerIndex, vehicleIndex,
      hiddenCustomers: allCustomers.length - customers.length,
      hiddenVehicles: allVehicles.length - vehicles.length,
    };
  }, [pairs, limit, focus]);

  const rows = Math.max(layout.customers.length, layout.vehicles.length, 1);
  const height = rows * ROW + 16;
  const leftY = (index: number) => 8 + ROW / 2 + index * ROW * (rows / Math.max(layout.customers.length, 1));
  const rightY = (index: number) => 8 + ROW / 2 + index * ROW * (rows / Math.max(layout.vehicles.length, 1));
  const focusable = selection && selection.kind !== "pair" ? selection : null;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 rounded-lg border bg-card p-3">
        <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Showing {layout.customers.length} customers and {layout.vehicles.length} vehicles with {layout.lines.length} matches.</span>
          {(layout.hiddenCustomers > 0 || layout.hiddenVehicles > 0) && <span>{layout.hiddenCustomers} customers and {layout.hiddenVehicles} vehicles with matches are not shown.</span>}
          <span>{noMatchCustomers} customers and {noMatchVehicles} vehicles have no match.</span>
        </div>
        <div className="mb-2 flex flex-wrap gap-2">
          {(layout.hiddenCustomers > 0 || layout.hiddenVehicles > 0) && <Button size="sm" variant="outline" onClick={() => setLimit((value) => value + STEP)}>Show more</Button>}
          {focus ? (
            <Button size="sm" variant="outline" onClick={() => setFocus(null)}>Show everyone again</Button>
          ) : focusable ? (
            <Button size="sm" variant="outline" onClick={() => setFocus(focusable)}>Focus on the selection</Button>
          ) : null}
        </div>

        {/* Lines between two columns need room; on phones the same matches are a list. */}
        <svg viewBox={`0 0 ${WIDTH} ${height}`} className="hidden w-full md:block" role="group" aria-label="Customers and the vehicles they match">
          {layout.lines.map((pair) => {
            const y1 = leftY(layout.customerIndex.get(pair.customer.id)!);
            const y2 = rightY(layout.vehicleIndex.get(pair.vehicle.id)!);
            const lit = isHighlighted(selection, pair.customer.id, pair.vehicle.id, pairs);
            const selected = selection?.kind === "pair" && selection.customerId === pair.customer.id && selection.vehicleId === pair.vehicle.id;
            const path = `M ${LABEL} ${y1} C ${WIDTH / 2} ${y1}, ${WIDTH / 2} ${y2}, ${WIDTH - LABEL} ${y2}`;
            const choose = () => select({ kind: "pair", customerId: pair.customer.id, vehicleId: pair.vehicle.id });
            return (
              <g key={pairKey(pair)} className={cn("cursor-pointer transition-opacity", !lit && "opacity-10")}>
                <path d={path} fill="none" strokeWidth={14} className="stroke-transparent" onClick={choose} />
                <path
                  d={path} fill="none" onClick={choose} role="button" tabIndex={0}
                  aria-label={`${pair.customer.name} and the ${pair.vehicle.label}: ${pair.summary}`}
                  onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(); } }}
                  strokeWidth={selected ? 3.5 : pair.tier === "strong" ? 2.5 : 1.5}
                  className={cn("outline-none", pair.tier === "strong" ? "stroke-primary" : "stroke-muted-foreground/60", selected && "stroke-foreground")}
                ><title>{pair.summary}</title></path>
              </g>
            );
          })}
          {layout.customers.map((customer, index) => (
            <Node key={customer.id} x={0} y={leftY(index)} anchor="start" label={customer.name}
              sub={`${customer.total} ${customer.total === 1 ? "match" : "matches"}${customer.strong ? `, ${customer.strong} strong` : ""}`}
              highlighted={isHighlighted(selection, customer.id, null, pairs)}
              selected={selection?.kind === "customer" && selection.id === customer.id}
              onSelect={() => select({ kind: "customer", id: customer.id })} />
          ))}
          {layout.vehicles.map(({ vehicle, positions }, index) => (
            <Node key={vehicle.id} x={WIDTH} y={rightY(index)} anchor="end" label={vehicle.label}
              sub={`${positions.length} ${positions.length === 1 ? "buyer" : "buyers"}`}
              highlighted={isHighlighted(selection, null, vehicle.id, pairs)}
              selected={selection?.kind === "vehicle" && selection.id === vehicle.id}
              onSelect={() => select({ kind: "vehicle", id: vehicle.id })} />
          ))}
        </svg>

        <ul className="flex flex-col gap-3 md:hidden">
          {layout.customers.map((customer) => (
            <li key={customer.id} className="rounded-md border p-3">
              <button type="button" className="font-medium" onClick={() => select({ kind: "customer", id: customer.id })}>{customer.name}</button>
              <ul className="mt-2 flex flex-col gap-1">
                {layout.lines.filter((pair) => pair.customer.id === customer.id).map((pair) => (
                  <li key={pairKey(pair)}>
                    <button type="button" className="text-left text-sm" onClick={() => select({ kind: "pair", customerId: pair.customer.id, vehicleId: pair.vehicle.id })}>
                      <span className={pair.tier === "strong" ? "text-primary" : ""}>{pair.vehicle.label}</span>
                      <span className="block text-xs text-muted-foreground">{pair.summary}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>

      <aside className="rounded-lg border bg-card p-4 lg:sticky lg:top-4 lg:self-start" aria-live="polite">
        <SelectionPanel
          selection={selection} pairs={pairs} onSelect={select}
          emptyHint="Choose a customer, a vehicle or a line to see the match and what to do next."
        />
      </aside>
    </div>
  );
}
