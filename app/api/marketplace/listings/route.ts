import { NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { vehicleEmbeddingText, storeEmbeddings } from "@/lib/ai/embed";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ vehicleId: z.uuid(), published: z.boolean() });

/** Publishes or removes a dealership vehicle from the public shopper marketplace. */
export async function PUT(request: Request) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  try {
    const db = await createClient();
    if (!body.value.published) {
      const { data, error } = await db.from("marketplace_listings").delete()
        .eq("vehicle_id", body.value.vehicleId).select("vehicle_id");
      if (error) throw new Error(`Could not remove marketplace listing: ${error.message}`);
      if (data.length === 0) return jsonError(404, "Published listing not found.");
      return NextResponse.json({ published: false });
    }

    const { data: vehicle, error: vehicleError } = await db.from("vehicles")
      .select("*").eq("id", body.value.vehicleId).maybeSingle();
    if (vehicleError) throw new Error(`Could not load vehicle for publishing: ${vehicleError.message}`);
    if (!vehicle) return jsonError(404, "Vehicle not found.");
    if (vehicle.status !== "available") return jsonError(409, "Only available vehicles can be published.");

    await storeEmbeddings(db, [{
      type: "vehicle",
      sourceId: vehicle.id,
      dealershipId: vehicle.dealership_id,
      text: vehicleEmbeddingText(vehicle),
    }]);
    const { error } = await db.from("marketplace_listings").upsert({
      vehicle_id: vehicle.id,
      dealership_id: auth.value.dealershipId,
      published_by: auth.value.id,
      published_at: new Date().toISOString(),
    }, { onConflict: "vehicle_id" });
    if (error) throw new Error(`Could not publish vehicle: ${error.message}`);
    return NextResponse.json({ published: true });
  } catch (error) {
    return serverError("marketplace.listing.update", error);
  }
}
