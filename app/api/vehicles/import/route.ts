import { after, NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { afterVehiclesAdded } from "@/lib/matching/vehicle-events";
import { toVehicleRow } from "@/lib/matching/vehicle-input";
import { createClient } from "@/lib/supabase/server";
import { parseCsv, type CsvRowError } from "@/lib/validation/csv";
import { vehicleInputSchema } from "@/lib/validation/schemas";
import type { TablesInsert } from "@/types/database";

const MAX_ROWS = 500;
const bodySchema = z.object({ csv: z.string().min(1, "The file is empty.").max(2_000_000) });

/**
 * Imports vehicles from CSV. Required columns: year, make, model, body_type,
 * drivetrain, fuel_type, mileage, price. Features are separated by ";".
 * Valid rows are imported even when others fail. Managers only.
 */
export async function POST(request: Request) {
  const auth = await requireApiUser({ managerOnly: true });
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  const { rows, errors } = parseCsv(body.value.csv, vehicleInputSchema, MAX_ROWS);
  const rowErrors: CsvRowError[] = [...errors];
  const supabase = await createClient();

  const stockNumbers = rows.map((row) => row.value.stock_number).filter((value): value is string => Boolean(value));
  const existing = stockNumbers.length
    ? await supabase.from("vehicles").select("stock_number").in("stock_number", stockNumbers)
    : { data: [], error: null };
  if (existing.error) return serverError("vehicles.import.existing", existing.error);
  const taken = new Set(existing.data.map((row) => row.stock_number));

  const inserts: TablesInsert<"vehicles">[] = [];
  for (const { row, value } of rows) {
    if (value.stock_number && taken.has(value.stock_number)) {
      rowErrors.push({ row, message: `Stock number ${value.stock_number} already exists` });
      continue;
    }
    const converted = toVehicleRow(value);
    if (!converted.ok) {
      rowErrors.push({ row, message: converted.error });
      continue;
    }
    if (value.stock_number) taken.add(value.stock_number);
    inserts.push({ ...converted.row, dealership_id: auth.value.dealershipId });
  }
  rowErrors.sort((a, b) => a.row - b.row);

  if (inserts.length === 0) return NextResponse.json({ imported: 0, errors: rowErrors }, { status: rowErrors.length ? 400 : 200 });

  const inserted = await supabase.from("vehicles").insert(inserts).select();
  if (inserted.error) return serverError("vehicles.import.insert", inserted.error);

  after(() => afterVehiclesAdded(supabase, inserted.data));
  return NextResponse.json({ imported: inserted.data.length, errors: rowErrors }, { status: 201 });
}
