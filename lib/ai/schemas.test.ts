import { zodResponseFormat } from "openai/helpers/zod";
import { describe, expect, it } from "vitest";
import { extractionSchema, profileSummarySchema, searchCriteriaSchema } from "./schemas";

type JsonSchema = { type?: string | string[]; properties?: Record<string, JsonSchema>; required?: string[]; additionalProperties?: boolean; items?: JsonSchema; anyOf?: JsonSchema[] };

/** Structured Outputs (strict mode) requires every object to list all its properties as required and forbid extras. */
function assertStrict(schema: JsonSchema, path: string): void {
  if (schema.properties) {
    expect(schema.additionalProperties, `${path}: additionalProperties`).toBe(false);
    expect([...(schema.required ?? [])].sort(), `${path}: required`).toEqual(Object.keys(schema.properties).sort());
    for (const [key, child] of Object.entries(schema.properties)) assertStrict(child, `${path}.${key}`);
  }
  if (schema.items) assertStrict(schema.items, `${path}[]`);
  for (const [index, option] of (schema.anyOf ?? []).entries()) assertStrict(option, `${path}|${index}`);
}

describe("AI output schemas", () => {
  it.each([
    ["conversation_extraction", extractionSchema],
    ["customer_summary", profileSummarySchema],
    ["search_criteria", searchCriteriaSchema],
  ] as const)("%s converts to a strict JSON schema the API accepts", (name, schema) => {
    const format = zodResponseFormat(schema, name);
    expect(format.type).toBe("json_schema");
    expect(format.json_schema.strict).toBe(true);
    assertStrict(format.json_schema.schema as JsonSchema, name);
  });

  it("rejects model output that breaks the contract", () => {
    expect(extractionSchema.safeParse({ preferences: [], purchase_intent: "urgent", purchase_timeline: null, trade_in: null, summary: "" }).success).toBe(false);
    expect(extractionSchema.safeParse({ preferences: [{ category: "colour", polarity: "include", value: "red", evidence_quote: "red", confidence: 1 }], purchase_intent: null, purchase_timeline: null, trade_in: null, summary: "" }).success).toBe(false);
  });
});
