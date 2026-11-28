import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { storeEmbeddings, vehicleEmbeddingText } from "@/lib/ai/embed";
import type { Database, Tables } from "@/types/database";

type Db = SupabaseClient<Database>;

/**
 * Follow-up work after vehicles are added: embed their descriptions for
 * semantic matching. Best effort, because the vehicles are already saved.
 */
export async function afterVehiclesAdded(db: Db, vehicles: Tables<"vehicles">[]): Promise<void> {
  try {
    await storeEmbeddings(db, vehicles.map((vehicle) => ({
      type: "vehicle" as const, sourceId: vehicle.id, dealershipId: vehicle.dealership_id, text: vehicleEmbeddingText(vehicle),
    })));
  } catch (error) {
    console.error("[vehicles.embed]", error instanceof Error ? error.message : error);
  }
}
