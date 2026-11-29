"use client";

import { useMemo, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { VectorMap } from "@/lib/matching/map-data";
import type { MatchPair } from "@/lib/matching/service";
import { cn } from "@/lib/utils";
import { SelectionPanel } from "./selection-panel";
import { useSelection } from "./use-selection";

const SIZE = 600;
const PAD = 30;
/** One colour per body type, cycling through the chart palette. */
const PALETTE = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)", "var(--chart-5)"];

/**
 * Vector map: every embedded customer profile (circle) and vehicle (square)
 * placed by meaning. Close together means similar descriptions. Selecting one
 * draws lines to its matches from the shared matching service.
 */
export function VectorView({ map, pairs }: { map: VectorMap; pairs: MatchPair[] }) {
  const [selection, select] = useSelection();
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1 });
  const drag = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const { place, colours } = useMemo(() => {
    const xs = map.points.map((point) => point.x);
    const ys = map.points.map((point) => point.y);
    const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const scale = (value: number, min: number, max: number) => PAD + ((value - min) / (max - min || 1)) * (SIZE - 2 * PAD);
    const place = new Map(map.points.map((point) => [`${point.kind}:${point.id}`, { x: scale(point.x, minX, maxX), y: scale(point.y, minY, maxY) }]));
    const types = [...new Set(map.points.map((point) => point.bodyType ?? "other"))].sort();
    return { place, colours: new Map(types.map((type, index) => [type, PALETTE[index % PALETTE.length]])) };
  }, [map.points]);

  const lines = useMemo(() => {
    if (!selection) return [];
    return pairs.filter((pair) => selection.kind === "customer" ? pair.customer.id === selection.id
      : selection.kind === "vehicle" ? pair.vehicle.id === selection.id
        : pair.customer.id === selection.customerId && pair.vehicle.id === selection.vehicleId)
      .map((pair) => ({ pair, from: place.get(`customer:${pair.customer.id}`), to: place.get(`vehicle:${pair.vehicle.id}`) }))
      .filter((line) => line.from && line.to);
  }, [selection, pairs, place]);

  if (map.points.length === 0) {
    return (
      <div className="rounded-lg border border-dashed bg-card p-8 text-center">
        <p className="font-medium">No embeddings yet</p>
        <p className="mx-auto mt-2 max-w-lg text-sm text-muted-foreground">
          The vector map places customers and vehicles by the meaning of their descriptions, which needs embeddings.{" "}
          {map.embedded.customers} of {map.totals.customers} customers and {map.embedded.vehicles} of {map.totals.vehicles} vehicles have one.
          Run <code className="rounded bg-muted px-1">npm run embed:missing</code> with an OpenAI key to create them. Matching still works on stated facts in the other views.
        </p>
      </div>
    );
  }

  const width = SIZE / view.zoom;
  const viewBox = `${view.x + (SIZE - width) / 2} ${view.y + (SIZE - width) / 2} ${width} ${width}`;
  const zoomBy = (factor: number) => setView((current) => ({ ...current, zoom: Math.min(8, Math.max(1, current.zoom * factor)) }));
  const lit = (kind: "customer" | "vehicle", id: string) => !selection
    || (selection.kind === kind && selection.id === id)
    || (selection.kind === "pair" && (kind === "customer" ? selection.customerId : selection.vehicleId) === id)
    || lines.some((line) => (kind === "customer" ? line.pair.customer.id : line.pair.vehicle.id) === id);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 rounded-lg border bg-card p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground">
            {map.embedded.customers} of {map.totals.customers} customers and {map.embedded.vehicles} of {map.totals.vehicles} vehicles placed.
            Distances are a flattened view of the embeddings, so treat them as approximate.
          </p>
          <div className="flex gap-1">
            <Button size="icon" variant="outline" aria-label="Zoom in" onClick={() => zoomBy(1.5)}><Plus className="size-4" aria-hidden /></Button>
            <Button size="icon" variant="outline" aria-label="Zoom out" onClick={() => zoomBy(1 / 1.5)}><Minus className="size-4" aria-hidden /></Button>
            <Button size="icon" variant="outline" aria-label="Reset view" onClick={() => setView({ x: 0, y: 0, zoom: 1 })}><RotateCcw className="size-4" aria-hidden /></Button>
          </div>
        </div>
        <svg
          ref={svgRef} viewBox={viewBox} className="aspect-square w-full touch-none select-none rounded-md bg-muted/30"
          role="group" aria-label="Customers and vehicles placed by meaning"
          onPointerDown={(event) => { drag.current = { x: view.x, y: view.y, startX: event.clientX, startY: event.clientY }; }}
          onPointerMove={(event) => {
            if (!drag.current || !svgRef.current) return;
            const perPixel = width / svgRef.current.clientWidth;
            const start = drag.current;
            setView((current) => ({ ...current, x: start.x - (event.clientX - start.startX) * perPixel, y: start.y - (event.clientY - start.startY) * perPixel }));
          }}
          onPointerUp={() => { drag.current = null; }} onPointerLeave={() => { drag.current = null; }}
        >
          {lines.map(({ pair, from, to }) => (
            <line key={`${pair.customer.id}:${pair.vehicle.id}`} x1={from!.x} y1={from!.y} x2={to!.x} y2={to!.y}
              strokeWidth={(pair.tier === "strong" ? 2 : 1.2) / view.zoom}
              className={pair.tier === "strong" ? "stroke-primary" : "stroke-muted-foreground"} />
          ))}
          {map.points.map((point) => {
            const at = place.get(`${point.kind}:${point.id}`)!;
            const r = 6 / Math.sqrt(view.zoom);
            const choose = () => select({ kind: point.kind, id: point.id });
            const selected = selection?.kind === point.kind && selection.id === point.id;
            const common = {
              role: "button", tabIndex: 0, "aria-label": `${point.label} (${point.kind})`, onClick: choose,
              onPointerDown: (event: React.PointerEvent) => event.stopPropagation(),
              onKeyDown: (event: React.KeyboardEvent) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); choose(); } },
              strokeWidth: (selected ? 2.5 : 1) / view.zoom,
              className: cn("cursor-pointer outline-none transition-opacity", selected ? "stroke-foreground" : "stroke-background", !lit(point.kind, point.id) && "opacity-20"),
            } as const;
            return point.kind === "customer" ? (
              <circle key={`c:${point.id}`} cx={at.x} cy={at.y} r={r} {...common} className={cn(common.className, "fill-primary")}><title>{point.label}</title></circle>
            ) : (
              <rect key={`v:${point.id}`} x={at.x - r} y={at.y - r} width={r * 2} height={r * 2} {...common} fill={colours.get(point.bodyType ?? "other")}><title>{point.label}</title></rect>
            );
          })}
        </svg>
        <ul className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground" aria-label="Legend">
          <li className="flex items-center gap-1"><span className="inline-block size-2.5 rounded-full bg-primary" /> Customer</li>
          {[...colours].map(([type, colour]) => (
            <li key={type} className="flex items-center gap-1"><span className="inline-block size-2.5" style={{ background: colour }} /> {type.replaceAll("_", " ")}</li>
          ))}
        </ul>
        {map.missing.length > 0 && (
          <details className="mt-2 text-xs text-muted-foreground">
            <summary className="cursor-pointer">{map.missing.length} not placed yet (no embedding)</summary>
            <p className="mt-1">{map.missing.join(", ")}</p>
          </details>
        )}
      </div>
      <aside className="rounded-lg border bg-card p-4 lg:sticky lg:top-4 lg:self-start" aria-live="polite">
        <SelectionPanel selection={selection} pairs={pairs} onSelect={select} emptyHint="Choose a dot to see its matches. Lines show matches; nearness alone is not a match." />
      </aside>
    </div>
  );
}
