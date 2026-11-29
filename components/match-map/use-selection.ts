"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";
import type { Selection } from "./selection-panel";

function parse(value: string | null): Selection {
  if (!value) return null;
  const [kind, first, second] = value.split(":");
  if (kind === "c" && first) return { kind: "customer", id: first };
  if (kind === "v" && first) return { kind: "vehicle", id: first };
  if (kind === "p" && first && second) return { kind: "pair", customerId: first, vehicleId: second };
  return null;
}

function serialize(selection: Selection): string | null {
  if (!selection) return null;
  if (selection.kind === "customer") return `c:${selection.id}`;
  if (selection.kind === "vehicle") return `v:${selection.id}`;
  return `p:${selection.customerId}:${selection.vehicleId}`;
}

/**
 * The Match map selection, kept in the page address (`?sel=…`) so a reload or
 * a shared link shows the same thing. Changing it does not reload the page.
 * Escape clears it.
 */
export function useSelection(): [Selection, (selection: Selection) => void] {
  const searchParams = useSearchParams();
  const selection = parse(searchParams.get("sel"));

  const select = useCallback((next: Selection) => {
    const params = new URLSearchParams(window.location.search);
    const value = serialize(next);
    if (value) params.set("sel", value);
    else params.delete("sel");
    const query = params.toString();
    window.history.replaceState(null, "", query ? `${window.location.pathname}?${query}` : window.location.pathname);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") select(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [select]);

  return [selection, select];
}

/** Whether a customer, vehicle or pair is part of the current selection (so it stays bright while the rest fades). */
export function isHighlighted(selection: Selection, customerId: string | null, vehicleId: string | null, pairs: { customer: { id: string }; vehicle: { id: string } }[]): boolean {
  if (!selection) return true;
  if (selection.kind === "pair") {
    return (customerId === null || customerId === selection.customerId) && (vehicleId === null || vehicleId === selection.vehicleId);
  }
  if (selection.kind === "customer") {
    if (customerId !== null) return customerId === selection.id;
    return pairs.some((pair) => pair.customer.id === selection.id && pair.vehicle.id === vehicleId);
  }
  if (vehicleId !== null) return vehicleId === selection.id;
  return pairs.some((pair) => pair.vehicle.id === selection.id && pair.customer.id === customerId);
}
