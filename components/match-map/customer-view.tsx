"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { TierBadge } from "@/components/shared/badges";
import { Input } from "@/components/ui/input";
import { formatMoney } from "@/lib/format";
import type { MapCustomer } from "@/lib/matching/map-data";
import type { CustomerVehicleView } from "@/lib/matching/service";
import { cn } from "@/lib/utils";
import { SelectionPanel, pairKey, vehicleHref } from "./selection-panel";
import { isHighlighted, useSelection } from "./use-selection";

const ROW = 52;
const WIDTH = 720;
const LEFT = 220;

/**
 * Per customer: one customer against the full available inventory. Matches
 * (the same pairs Insights shows) are joined by lines; vehicles that came
 * close say what fell short; every other vehicle says why it was ruled out.
 */
export function CustomerView({ customers, selectedId, view, customerName }: {
  customers: MapCustomer[];
  selectedId: string | null;
  view: CustomerVehicleView | null;
  customerName: string | null;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const [selection, select] = useSelection();
  const hrefFor = (id: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("c", id);
    params.delete("sel");
    return `${pathname}?${params.toString()}`;
  };
  const visible = customers.filter((customer) => customer.name.toLowerCase().includes(query.trim().toLowerCase()));
  const matches = view?.matches ?? [];
  const height = Math.max(matches.length, 1) * ROW + 16;
  const centre = height / 2;

  return (
    <div className="grid gap-4 lg:grid-cols-[240px_1fr_300px]">
      <nav aria-label="Customers" className="flex flex-col gap-2 rounded-lg border bg-card p-3 lg:max-h-[70vh] lg:overflow-y-auto">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input aria-label="Find a customer" placeholder="Find a customer" value={query} onChange={(event) => setQuery(event.target.value)} className="pl-8" />
        </div>
        <ul className="flex flex-col gap-1">
          {visible.map((customer) => (
            <li key={customer.id}>
              <Link
                href={hrefFor(customer.id)} aria-current={customer.id === selectedId ? "page" : undefined}
                className={cn("flex items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent", customer.id === selectedId && "bg-accent text-primary")}
              >
                <span className="truncate">{customer.name}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{customer.statedAnything ? customer.matches : "nothing stated"}</span>
              </Link>
            </li>
          ))}
          {visible.length === 0 && <li className="px-2 py-4 text-center text-xs text-muted-foreground">No customer by that name.</li>}
        </ul>
      </nav>

      <section className="min-w-0 rounded-lg border bg-card p-3" aria-label={customerName ? `Vehicles for ${customerName}` : "Vehicles"}>
        {!view || !customerName ? (
          <p className="py-10 text-center text-sm text-muted-foreground">Choose a customer to see every vehicle in stock against what they asked for.</p>
        ) : (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-heading text-lg font-medium">{customerName}</h2>
              <p className="text-xs text-muted-foreground">
                {matches.length} {matches.length === 1 ? "match" : "matches"} · {view.close.length} close · {view.excluded.length} ruled out ·{" "}
                <Link href={`/customers/${selectedId}`} className="underline">Open their page</Link>
              </p>
            </div>

            {matches.length === 0 ? (
              <p className="rounded-md border border-dashed p-4 text-sm text-muted-foreground">
                Nothing in stock meets {customerName}&apos;s requirements.{view.close[0] ? ` Closest: the ${view.close[0].vehicle.label} (${view.close[0].shortfall.toLowerCase()})` : ""}
              </p>
            ) : (
              <>
                <svg viewBox={`0 0 ${WIDTH} ${height}`} className="hidden w-full md:block" role="group" aria-label={`${customerName}'s matches`}>
                  <g>
                    <rect x={0} y={centre - 20} width={LEFT - 20} height={40} rx={6} className="fill-accent stroke-primary" />
                    <text x={12} y={centre + 4} className="fill-foreground text-[13px] font-medium">{customerName.length > 24 ? `${customerName.slice(0, 23)}…` : customerName}</text>
                  </g>
                  {matches.map((pair, index) => {
                    const y = 8 + ROW / 2 + index * ROW;
                    const choose = () => select({ kind: "pair", customerId: pair.customer.id, vehicleId: pair.vehicle.id });
                    const lit = isHighlighted(selection, null, pair.vehicle.id, matches);
                    const chosen = selection?.kind === "pair" && selection.vehicleId === pair.vehicle.id;
                    return (
                      <g key={pairKey(pair)} role="button" tabIndex={0} onClick={choose} aria-pressed={chosen}
                        aria-label={`${pair.vehicle.label}: ${pair.summary}`}
                        onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(); } }}
                        className={cn("cursor-pointer outline-none transition-opacity", !lit && "opacity-25")}>
                        <title>{pair.summary}</title>
                        <path d={`M ${LEFT - 20} ${centre} C ${LEFT + 60} ${centre}, ${LEFT + 60} ${y}, ${LEFT + 120} ${y}`} fill="none"
                          strokeWidth={chosen ? 3.5 : pair.tier === "strong" ? 2.5 : 1.5}
                          className={pair.tier === "strong" ? "stroke-primary" : "stroke-muted-foreground/60"} />
                        <rect x={LEFT + 120} y={y - 21} width={WIDTH - LEFT - 120} height={42} rx={6}
                          className={cn("fill-card stroke-border", chosen && "stroke-primary")} strokeWidth={chosen ? 2 : 1} />
                        <text x={LEFT + 132} y={y - 4} className="fill-foreground text-[12px] font-medium">{pair.vehicle.label} · {formatMoney(pair.vehicle.price)}</text>
                        <text x={LEFT + 132} y={y + 11} className="fill-muted-foreground text-[10px]">{pair.summary.length > 70 ? `${pair.summary.slice(0, 69)}…` : pair.summary}</text>
                      </g>
                    );
                  })}
                </svg>
                <ul className="flex flex-col gap-2 md:hidden">
                  {matches.map((pair) => (
                    <li key={pairKey(pair)}>
                      <button type="button" onClick={() => select({ kind: "pair", customerId: pair.customer.id, vehicleId: pair.vehicle.id })}
                        className="flex w-full flex-col gap-1 rounded-md border p-2 text-left text-sm">
                        <span className="flex items-center justify-between gap-2"><span className="font-medium">{pair.vehicle.label}</span><TierBadge tier={pair.tier} /></span>
                        <span className="text-xs text-muted-foreground">{pair.summary}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {view.close.length > 0 && (
              <details open={matches.length === 0}>
                <summary className="cursor-pointer text-sm font-medium">Close but not quite ({view.close.length})</summary>
                <ul className="mt-2 flex flex-col gap-1 text-sm">
                  {view.close.map(({ vehicle, shortfall }) => (
                    <li key={vehicle.id} className="flex flex-wrap justify-between gap-2 rounded-md px-2 py-1 hover:bg-accent/50">
                      <Link href={vehicleHref(vehicle)} className="hover:underline">{vehicle.label}</Link>
                      <span className="text-xs text-muted-foreground">{shortfall}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {view.excluded.length > 0 && (
              <details>
                <summary className="cursor-pointer text-sm font-medium">Ruled out ({view.excluded.length})</summary>
                <ul className="mt-2 flex flex-col gap-1 text-sm">
                  {view.excluded.map(({ vehicle, reason }) => (
                    <li key={vehicle.id} className="flex flex-wrap justify-between gap-2 rounded-md px-2 py-1 hover:bg-accent/50">
                      <Link href={vehicleHref(vehicle)} className="hover:underline">{vehicle.label}</Link>
                      <span className="text-xs text-muted-foreground">{reason}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>
        )}
      </section>

      <aside className="rounded-lg border bg-card p-4 lg:sticky lg:top-4 lg:self-start" aria-live="polite">
        <SelectionPanel selection={selection} pairs={matches} onSelect={select} emptyHint="Choose a matched vehicle to see why it fits and what to do next." />
      </aside>
    </div>
  );
}
