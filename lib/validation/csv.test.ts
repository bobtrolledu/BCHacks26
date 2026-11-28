import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseCsv } from "./csv";

const schema = z.object({ customer_email: z.email(), content: z.string().min(1) });

describe("parseCsv", () => {
  it("returns valid rows and reports invalid ones by line number", () => {
    const csv = "Customer Email,Content\njames@example.com,\"Wants AWD, sedan\"\nnot-an-email,hello\n\nlaura@example.com,\n";
    const { rows, errors } = parseCsv(csv, schema, 100);
    expect(rows).toEqual([{ row: 2, value: { customer_email: "james@example.com", content: "Wants AWD, sedan" } }]);
    expect(errors.map((error) => error.row)).toEqual([3, 4]);
  });

  it("rejects files over the row limit", () => {
    const { rows, errors } = parseCsv("customer_email,content\na@b.co,x\nc@d.co,y", schema, 1);
    expect(rows).toEqual([]);
    expect(errors[0].message).toContain("limit is 1");
  });
});
