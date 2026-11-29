import Papa from "papaparse";
import type { z } from "zod";

export interface CsvRowError {
  row: number;
  message: string;
}

/**
 * Parses CSV text and validates each row against `schema`. Bad rows are
 * reported with their line number; good rows are still returned.
 */
export function parseCsv<T extends z.ZodType>(
  text: string,
  schema: T,
  maxRows: number,
): { rows: { row: number; value: z.infer<T> }[]; errors: CsvRowError[] } {
  const parsed = Papa.parse<Record<string, string>>(text.trim(), {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (header) => header.trim().toLowerCase().replace(/\s+/g, "_"),
  });

  const rows: { row: number; value: z.infer<T> }[] = [];
  const errors: CsvRowError[] = parsed.errors
    .filter((error) => error.type !== "Delimiter")
    .map((error) => ({ row: (error.row ?? 0) + 2, message: error.message }));

  if (parsed.data.length > maxRows) {
    return { rows: [], errors: [{ row: 0, message: `The file has ${parsed.data.length} rows. The limit is ${maxRows} per import.` }] };
  }

  parsed.data.forEach((record, index) => {
    const result = schema.safeParse(record);
    const row = index + 2; // +1 for the header line, +1 for 1-based numbering
    if (result.success) rows.push({ row, value: result.data });
    else errors.push({ row, message: result.error.issues.map((issue) => `${issue.path.join(".") || "row"}: ${issue.message}`).join("; ") });
  });

  return { rows, errors };
}
