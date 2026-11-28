/**
 * Confirms the OpenAI key can reach both configured models, with one tiny
 * request each. Run this before `npm run process:all`.
 *
 * Run with: npm run check:ai
 */
import { loadEnvConfig } from "@next/env";
import { z } from "zod";

loadEnvConfig(process.cwd());

async function main() {
  const { chatModel, embeddingModel, embedTexts, generateStructured } = await import("@/lib/ai/openai");
  let ok = true;

  try {
    const [vector] = await embedTexts(["AWD performance sedan"]);
    console.log(`PASS  embeddings (${embeddingModel()}): ${vector.length} dimensions`);
    if (vector.length !== 1536) {
      ok = false;
      console.log("FAIL  the database expects 1536-dimension vectors");
    }
  } catch (error) {
    ok = false;
    console.log(`FAIL  embeddings (${embeddingModel()}): ${error instanceof Error ? error.message : error}`);
  }

  try {
    const result = await generateStructured({
      schema: z.object({ body_type: z.string() }), name: "check",
      system: "Extract the vehicle body type the customer wants, in one lowercase word.", user: "I want a sedan.",
    });
    console.log(`PASS  structured output (${chatModel()}): ${JSON.stringify(result)}`);
  } catch (error) {
    ok = false;
    console.log(`FAIL  structured output (${chatModel()}): ${error instanceof Error ? error.message : error}`);
  }

  if (!ok) process.exit(1);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
