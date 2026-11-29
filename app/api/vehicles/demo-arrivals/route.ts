import { after, NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { insertVehicle } from "@/lib/db/vehicles";
import { findDemoArrival } from "@/lib/demo/arrivals";
import { getServerEnv } from "@/lib/env/server";
import { afterVehiclesAdded } from "@/lib/matching/vehicle-events";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ key: z.string().trim().min(1).max(40) });

/**
 * Adds one prepared demo arrival to inventory through the same path as a vehicle
 * typed in by hand, so matching and the new-inventory automation run. Managers
 * only, and only when DEMO_ARRIVALS is on. Adding the same arrival twice is refused.
 */
export async function POST(request: Request) {
  if (!getServerEnv().DEMO_ARRIVALS) return jsonError(404, "Demo arrivals are turned off.");
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  const arrival = findDemoArrival(body.value.key);
  if (!arrival) return jsonError(404, "No demo arrival with that name.");

  const supabase = await createClient();
  try {
    const result = await insertVehicle(supabase, auth.value.dealershipId, arrival.vehicle);
    if (!result.ok) return jsonError(result.status, result.status === 409 ? "This demo arrival is already in inventory." : result.error);
    after(() => afterVehiclesAdded(supabase, [result.vehicle]));
    return NextResponse.json({ id: result.vehicle.id }, { status: 201 });
  } catch (error) {
    return serverError("vehicles.demoArrival", error);
  }
}
