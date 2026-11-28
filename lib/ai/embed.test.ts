import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("./openai", () => ({ embeddingModel: () => "test", embedTexts: async () => [] }));

const { chunkText } = await import("./embed");

describe("chunkText", () => {
  it("keeps short text as one chunk and drops empty text", () => {
    expect(chunkText("Looking for an AWD sedan.")).toEqual(["Looking for an AWD sedan."]);
    expect(chunkText("   ")).toEqual([]);
  });

  it("splits long text on paragraphs without losing content", () => {
    const paragraphs = Array.from({ length: 6 }, (_, index) => `Paragraph ${index} ` + "word ".repeat(60).trim());
    const chunks = chunkText(paragraphs.join("\n\n"), 700);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.every((chunk) => chunk.length <= 700)).toBe(true);
    for (let index = 0; index < 6; index += 1) expect(chunks.join(" ")).toContain(`Paragraph ${index}`);
  });
});
