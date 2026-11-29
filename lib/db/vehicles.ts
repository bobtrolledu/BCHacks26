import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { BODY_TYPES } from "@/lib/matching/normalize";
import { toVehicleRow } from "@/lib/matching/vehicle-input";
import type { VehicleInput } from "@/lib/validation/schemas";
import type { Database, Tables } from "@/types/database";

type Db = SupabaseClient<Database>;

export const VEHICLE_PAGE_SIZE = 12;
/** Vehicles on the lot at least this long are flagged as aging. */
export const AGING_DAYS = 60;
const DAY_MS = 24 * 60 * 60 * 1000;

export const vehicleFiltersSchema = z.object({
  q: z.string().trim().max(60).optional().catch(undefined),
  status: z.enum(["available", "pending", "sold"]).optional().catch(undefined),
  body: z.enum(BODY_TYPES).optional().catch(undefined),
  age: z.enum(["aging", "fresh"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).catch(1),
});
export type VehicleFilters = z.infer<typeof vehicleFiltersSchema>;

/** ISO timestamp before which an available vehicle counts as aging. */
export function agingCutoff(now: number = Date.now()): string {
  return new Date(now - AGING_DAYS * DAY_MS).toISOString();
}

/** One page of inventory, oldest first, filtered in Postgres. */
export async function listVehicles(db: Db, filters: VehicleFilters): Promise<{ rows: Tables<"vehicles">[]; total: number }> {
  let query = db.from("vehicles").select("*", { count: "exact" });
  const search = filters.q?.replace(/[%,()*\\]/g, " ").trim();
  if (search) query = query.or(`make.ilike.%${search}%,model.ilike.%${search}%,stock_number.ilike.%${search}%,trim.ilike.%${search}%`);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.body) query = query.eq("body_type", filters.body);
  if (filters.age === "aging") query = query.lte("acquired_at", agingCutoff()).eq("status", "available");
  if (filters.age === "fresh") query = query.gt("acquired_at", agingCutoff());

  const from = (filters.page - 1) * VEHICLE_PAGE_SIZE;
  const { data, count, error } = await query
    .order("acquired_at", { ascending: true }).order("id").range(from, from + VEHICLE_PAGE_SIZE - 1);
  if (error) throw new Error(`Could not load inventory: ${error.message}`);
  return { rows: data, total: count ?? 0 };
}

export type InsertVehicleResult =
  | { ok: true; vehicle: Tables<"vehicles"> }
  | { ok: false; status: 400 | 409; error: string };

/** Adds one vehicle to a dealership's inventory with standardized attributes. Database failures throw. */
export async function insertVehicle(db: Db, dealershipId: string, input: VehicleInput): Promise<InsertVehicleResult> {
  const converted = toVehicleRow(input);
  if (!converted.ok) return { ok: false, status: 400, error: converted.error };
  const { data, error } = await db.from("vehicles").insert({ ...converted.row, dealership_id: dealershipId }).select().single();
  if (error?.code === "23505") return { ok: false, status: 409, error: "A vehicle with this stock number already exists." };
  if (error) throw new Error(`Could not add the vehicle: ${error.message}`);
  return { ok: true, vehicle: data };
}

/** Which of these stock numbers the signed-in manager's dealership already has, in any status. RLS limits the lookup to that dealership. */
export async function existingStockNumbers(db: Db, stockNumbers: string[]): Promise<Set<string>> {
  if (stockNumbers.length === 0) return new Set();
  const { data, error } = await db.from("vehicles").select("stock_number").in("stock_number", stockNumbers);
  if (error) throw new Error(`Could not check stock numbers: ${error.message}`);
  return new Set(data.map((row) => row.stock_number).filter((value): value is string => value !== null));
}
