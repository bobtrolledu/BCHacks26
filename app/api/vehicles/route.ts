import { after, NextResponse } from "next/server";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { afterVehiclesAdded } from "@/lib/matching/vehicle-events";
import { toVehicleRow } from "@/lib/matching/vehicle-input";
import { createClient } from "@/lib/supabase/server";
import { vehicleInputSchema } from "@/lib/validation/schemas";

/** Adds one vehicle to inventory with standardized attributes. Managers only. */
export async function POST(request: Request) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, vehicleInputSchema);
  if (!body.ok) return body.response;

  const converted = toVehicleRow(body.value);
  if (!converted.ok) return jsonError(400, converted.error);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicles").insert({ ...converted.row, dealership_id: auth.value.dealershipId }).select().single();
  if (error) {
    if (error.code === "23505") return jsonError(409, "A vehicle with this stock number already exists.");
    return serverError("vehicles.insert", error);
  }

  after(() => afterVehiclesAdded(supabase, [data]));
  return NextResponse.json({ id: data.id }, { status: 201 });
}
