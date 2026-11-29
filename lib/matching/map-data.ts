import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { projectTo2d } from "./projection";
import type { MatchPair } from "./service";

type Db = SupabaseClient<Database>;

/**
 * Extra data the Match map needs around the shared matches: who could be
 * matched at all, and the embeddings for the vector view. Matches themselves
 * always come from lib/matching/service.ts.
 */

export interface MapCustomer {
  id: string;
  name: string;
  /** Number of matches with the current filters. */
  matches: number;
  strong: number;
  /** False when the customer has not said what they want, so nothing can be matched. */
  statedAnything: boolean;
}

export interface MapCounts {
  availableVehicles: number;
  openCustomers: number;
  customersWithNothingStated: number;
}

/** Open customers (active or dormant) with how many matches each has, most strong matches first. */
export async function listMapCustomers(db: Db, pairs: MatchPair[]): Promise<{ customers: MapCustomer[]; counts: MapCounts }> {
  const [customers, vehicles] = await Promise.all([
    db.from("customers").select("id, first_name, last_name, customer_preferences(count)")
      .in("status", ["active", "dormant"]).eq("customer_preferences.is_active", true),
    db.from("vehicles").select("*", { count: "exact", head: true }).eq("status", "available"),
  ]);
  if (customers.error) throw new Error(`Could not load customers: ${customers.error.message}`);
  if (vehicles.error) throw new Error(`Could not count vehicles: ${vehicles.error.message}`);

  const tally = new Map<string, { matches: number; strong: number }>();
  for (const pair of pairs) {
    const entry = tally.get(pair.customer.id) ?? { matches: 0, strong: 0 };
    entry.matches += 1;
    if (pair.tier === "strong") entry.strong += 1;
    tally.set(pair.customer.id, entry);
  }
  const list = customers.data.map((customer) => ({
    id: customer.id,
    name: `${customer.first_name} ${customer.last_name}`,
    matches: tally.get(customer.id)?.matches ?? 0,
    strong: tally.get(customer.id)?.strong ?? 0,
    statedAnything: (customer.customer_preferences[0]?.count ?? 0) > 0,
  })).sort((a, b) => b.strong - a.strong || b.matches - a.matches || Number(b.statedAnything) - Number(a.statedAnything) || a.name.localeCompare(b.name));

  return {
    customers: list,
    counts: {
      availableVehicles: vehicles.count ?? 0,
      openCustomers: list.length,
      customersWithNothingStated: list.filter((customer) => !customer.statedAnything).length,
    },
  };
}

export interface VectorPoint {
  id: string;
  kind: "customer" | "vehicle";
  label: string;
  /** Vehicles only, for colour. */
  bodyType: string | null;
  x: number;
  y: number;
}

export interface VectorMap {
  points: VectorPoint[];
  embedded: { customers: number; vehicles: number };
  totals: { customers: number; vehicles: number };
  /** Names of open customers and available vehicles that have no embedding yet. */
  missing: string[];
}

/**
 * Every embedded customer profile and available vehicle, from the existing
 * embeddings table, placed on a flat map by principal component analysis.
 * Read through the manager's own client, so RLS limits it to their dealership.
 */
export async function getVectorMap(db: Db): Promise<VectorMap> {
  const [customers, vehicles, embeddings] = await Promise.all([
    db.from("customers").select("id, first_name, last_name").in("status", ["active", "dormant"]),
    db.from("vehicles").select("id, year, make, model, body_type").eq("status", "available"),
    db.from("embeddings").select("source_id, content_type, embedding").in("content_type", ["customer_profile", "vehicle"]).eq("chunk_index", 0),
  ]);
  for (const result of [customers, vehicles, embeddings]) {
    if (result.error) throw new Error(`Could not load the vector map: ${result.error.message}`);
  }

  const customerNames = new Map(customers.data!.map((row) => [row.id, `${row.first_name} ${row.last_name}`]));
  const vehicleInfo = new Map(vehicles.data!.map((row) => [row.id, { label: `${row.year} ${row.make} ${row.model}`, bodyType: row.body_type }]));
  const rows = embeddings.data!.filter((row) =>
    (row.content_type === "customer_profile" && customerNames.has(row.source_id)) || (row.content_type === "vehicle" && vehicleInfo.has(row.source_id)));

  const positions = projectTo2d(rows.map((row) => JSON.parse(row.embedding) as number[]));
  const points: VectorPoint[] = rows.map((row, index) => {
    const isCustomer = row.content_type === "customer_profile";
    return {
      id: row.source_id,
      kind: isCustomer ? "customer" : "vehicle",
      label: isCustomer ? customerNames.get(row.source_id)! : vehicleInfo.get(row.source_id)!.label,
      bodyType: isCustomer ? null : vehicleInfo.get(row.source_id)!.bodyType,
      ...positions[index],
    };
  });

  const embeddedIds = new Set(points.map((point) => point.id));
  return {
    points,
    embedded: { customers: points.filter((point) => point.kind === "customer").length, vehicles: points.filter((point) => point.kind === "vehicle").length },
    totals: { customers: customerNames.size, vehicles: vehicleInfo.size },
    missing: [
      ...[...customerNames].filter(([id]) => !embeddedIds.has(id)).map(([, name]) => name),
      ...[...vehicleInfo].filter(([id]) => !embeddedIds.has(id)).map(([, info]) => info.label),
    ],
  };
}
