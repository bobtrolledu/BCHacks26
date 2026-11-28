import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { storeEmbeddings, vehicleEmbeddingText } from "@/lib/ai/embed";
import { runAutomation } from "@/lib/automations/engine";
import type { Database, Tables } from "@/types/database";

type Db = SupabaseClient<Database>;

/**
 * Follow-up work after vehicles are added: embed their descriptions for
 * semantic matching, then run the "new inventory match" automation for them.
 * Best effort, because the vehicles are already saved.
 */
export async function afterVehiclesAdded(db: Db, vehicles: Tables<"vehicles">[]): Promise<void> {
  try {
    await storeEmbeddings(db, vehicles.map((vehicle) => ({
      type: "vehicle" as const, sourceId: vehicle.id, dealershipId: vehicle.dealership_id, text: vehicleEmbeddingText(vehicle),
    })));
  } catch (error) {
    console.error("[vehicles.embed]", error instanceof Error ? error.message : error);
  }

  if (vehicles.length > 0) {
    await runAutomation(db, vehicles[0].dealership_id, "new_inventory_match", {
      type: "event", ref: vehicles.length === 1 ? `vehicle:${vehicles[0].id}` : `import:${vehicles.length} vehicles`,
      vehicleIds: vehicles.map((vehicle) => vehicle.id),
    });
  }
}

/** Refreshes the semantic vector when an already-published vehicle is edited. */
export async function afterVehicleUpdated(db: Db, vehicle: Tables<"vehicles">): Promise<void> {
  const listing = await db.from("marketplace_listings").select("vehicle_id").eq("vehicle_id", vehicle.id).maybeSingle();
  if (listing.error) {
    console.error("[marketplace.vehicle.refresh]", listing.error.message);
    return;
  }
  if (!listing.data) return;

  try {
    await storeEmbeddings(db, [{
      type: "vehicle",
      sourceId: vehicle.id,
      dealershipId: vehicle.dealership_id,
      text: vehicleEmbeddingText(vehicle),
    }]);
  } catch (error) {
    console.error("[marketplace.vehicle.embed]", error instanceof Error ? error.message : error);
  }
}
