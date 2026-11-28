import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { computeMatches, saveStrongMatches } from "@/lib/matching/run";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({
  customerId: z.uuid().optional(),
  vehicleId: z.uuid().optional(),
  /** When true, strong matches without an opportunity are saved as new opportunities. */
  save: z.boolean().default(false),
});

/** Runs the matching engine for one customer, one vehicle, or the whole dealership. */
export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  try {
    const supabase = await createClient();
    const scope = { customerId: body.value.customerId, vehicleId: body.value.vehicleId };
    if (body.value.save) {
      const { created, alreadyExisting } = await saveStrongMatches(supabase, auth.value.dealershipId, scope, "matching");
      return NextResponse.json({ created: created.length, alreadyExisting });
    }
    const matches = await computeMatches(supabase, scope);
    const existing = await supabase.from("opportunities").select("id, customer_id, vehicle_id, status");
    if (existing.error) return serverError("matching.opportunities", existing.error);
    const opportunityByPair = new Map(existing.data.map((row) => [`${row.customer_id}:${row.vehicle_id}`, row]));
    return NextResponse.json({
      matches: matches.map((match) => ({
        ...match,
        opportunity: opportunityByPair.get(`${match.customer.id}:${match.vehicle.id}`) ?? null,
      })),
    });
  } catch (error) {
    return serverError("matching.run", error);
  }
}
