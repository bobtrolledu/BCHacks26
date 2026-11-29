import { after, NextResponse } from "next/server";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { insertVehicle } from "@/lib/db/vehicles";
import { afterVehiclesAdded } from "@/lib/matching/vehicle-events";
import { createClient } from "@/lib/supabase/server";
import { vehicleInputSchema } from "@/lib/validation/schemas";

/** Adds one vehicle to inventory with standardized attributes. Managers only. */
export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, vehicleInputSchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  try {
    const result = await insertVehicle(supabase, auth.value.dealershipId, body.value);
    if (!result.ok) return jsonError(result.status, result.error);
    after(() => afterVehiclesAdded(supabase, [result.vehicle]));
    return NextResponse.json({ id: result.vehicle.id }, { status: 201 });
  } catch (error) {
    return serverError("vehicles.insert", error);
  }
}
