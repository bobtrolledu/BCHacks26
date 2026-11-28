import { after, NextResponse } from "next/server";
import { z } from "zod";
import { jsonError, parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { afterVehicleUpdated } from "@/lib/matching/vehicle-events";
import { createClient } from "@/lib/supabase/server";
import { vehicleUpdateSchema } from "@/lib/validation/schemas";

/** Updates a vehicle's availability or price. Managers only. */
export async function PATCH(request: Request, context: RouteContext<"/api/vehicles/[id]">) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const id = z.uuid().safeParse((await context.params).id);
  if (!id.success) return jsonError(400, "Invalid vehicle id.");
  const body = await parseBody(request, vehicleUpdateSchema);
  if (!body.ok) return body.response;

  const supabase = await createClient();
  const { data, error } = await supabase.from("vehicles").update(body.value).eq("id", id.data).select("*").maybeSingle();
  if (error) return serverError("vehicles.update", error);
  if (!data) return jsonError(404, "Vehicle not found.");
  after(() => afterVehicleUpdated(supabase, data));
  return NextResponse.json({ ok: true });
}
