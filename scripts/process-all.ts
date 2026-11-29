/**
 * Runs AI extraction on every conversation, rebuilds every customer profile
 * and generates embeddings for conversations, profiles and vehicles.
 *
 * Run with: npm run process:all            (demo dealership)
 *           npm run process:all -- --embeddings-only
 *           npm run embed:missing          (embeddings only, skipping anything already embedded)
 */
import { loadEnvConfig } from "@next/env";
import { DEMO_DEALERSHIP } from "./seed/data/users";

loadEnvConfig(process.cwd());

const CONCURRENCY = 6;

/** Runs `worker` over `items` with a fixed number in flight, collecting failures instead of stopping. */
async function pool<T>(items: T[], label: string, worker: (item: T) => Promise<void>): Promise<number> {
  let next = 0;
  let done = 0;
  let failed = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
      while (next < items.length) {
        const item = items[next++];
        try {
          await worker(item);
        } catch (error) {
          failed += 1;
          console.error(`  ${label} failed:`, error instanceof Error ? error.message : error);
        }
        done += 1;
        if (done % 20 === 0 || done === items.length) console.log(`  ${label}: ${done}/${items.length}`);
      }
    }),
  );
  return failed;
}

async function main() {
  const missingOnly = process.argv.includes("--missing-only");
  const embeddingsOnly = missingOnly || process.argv.includes("--embeddings-only");
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { processConversation } = await import("@/lib/ai/process");
  const { refreshCustomerProfile } = await import("@/lib/ai/profile");
  const { storeEmbeddings, vehicleEmbeddingText, profileEmbeddingText } = await import("@/lib/ai/embed");
  const db = createAdminClient();
  const dealershipId = DEMO_DEALERSHIP.id;
  let failures = 0;

  const conversations = await db.from("conversations")
    .select("id, customer_id, direction, subject, content").eq("dealership_id", dealershipId);
  if (conversations.error) throw new Error(conversations.error.message);
  const customerIds = [...new Set(conversations.data.map((conversation) => conversation.customer_id))];

  if (!embeddingsOnly) {
    console.log(`Extracting preferences from ${conversations.data.length} conversations…`);
    let stored = 0;
    let rejected = 0;
    failures += await pool(conversations.data, "extraction", async (conversation) => {
      const result = await processConversation(db, conversation.id);
      stored += result.preferencesStored;
      rejected += result.rejected.length;
    });
    console.log(`  stored ${stored} preferences, rejected ${rejected} unsupported ones`);

    console.log(`Rebuilding ${customerIds.length} customer profiles…`);
    failures += await pool(customerIds, "profile", async (customerId) => {
      await refreshCustomerProfile(db, customerId);
    });
  }

  console.log("Generating embeddings…");
  const [vehicles, profiles] = await Promise.all([
    db.from("vehicles").select("*").eq("dealership_id", dealershipId),
    db.from("customer_profiles").select("*").eq("dealership_id", dealershipId),
  ]);
  if (vehicles.error) throw new Error(vehicles.error.message);
  if (profiles.error) throw new Error(profiles.error.message);

  // With --missing-only, sources that already have an embedding are left as they are.
  const embedded = new Set<string>();
  if (missingOnly) {
    const existing = await db.from("embeddings").select("content_type, source_id")
      .eq("dealership_id", dealershipId).eq("chunk_index", 0);
    if (existing.error) throw new Error(existing.error.message);
    for (const row of existing.data) embedded.add(`${row.content_type}:${row.source_id}`);
  }
  const sources = [
    ...conversations.data.filter((conversation) => conversation.direction !== "outbound").map((conversation) => ({
      type: "conversation" as const, sourceId: conversation.id, dealershipId,
      text: conversation.subject ? `${conversation.subject}\n\n${conversation.content}` : conversation.content,
    })),
    ...profiles.data.map((profile) => ({
      type: "customer_profile" as const, sourceId: profile.customer_id, dealershipId, text: profileEmbeddingText(profile),
    })),
    ...vehicles.data.map((vehicle) => ({
      type: "vehicle" as const, sourceId: vehicle.id, dealershipId, text: vehicleEmbeddingText(vehicle),
    })),
  ].filter((source) => !embedded.has(`${source.type}:${source.sourceId}`));
  if (missingOnly) console.log(`  ${sources.length} sources have no embedding yet`);
  const count = await storeEmbeddings(db, sources);
  console.log(`  stored ${count} embeddings`);

  if (failures > 0) {
    console.error(`\nFinished with ${failures} failure(s).`);
    process.exit(1);
  }
  console.log("\nProcessing complete.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
