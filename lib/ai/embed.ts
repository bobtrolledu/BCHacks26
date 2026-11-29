import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Enums, Tables } from "@/types/database";
import { deriveVehicleTraits, traitLabel } from "@/lib/matching/traits";
import { embeddingModel, embedTexts } from "./openai";

type Db = SupabaseClient<Database>;

const MAX_CHUNK_CHARS = 1200;

/** Splits long text on paragraph boundaries so each chunk stays focused. Short text is one chunk. */
export function chunkText(text: string, maxChars: number = MAX_CHUNK_CHARS): string[] {
  const clean = text.trim();
  if (clean.length <= maxChars) return clean ? [clean] : [];

  const chunks: string[] = [];
  let current = "";
  for (const paragraph of clean.split(/\n{2,}/)) {
    const pieces = paragraph.length > maxChars ? (paragraph.match(new RegExp(`.{1,${maxChars}}(\\s|$)`, "gs")) ?? [paragraph]) : [paragraph];
    for (const piece of pieces) {
      if (current && current.length + piece.length + 2 > maxChars) {
        chunks.push(current.trim());
        current = "";
      }
      current += (current ? "\n\n" : "") + piece.trim();
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks;
}

export interface EmbeddingSource {
  type: Enums<"embedding_type">;
  sourceId: string;
  dealershipId: string;
  text: string;
}

/** Text that represents a vehicle for semantic matching. */
export function vehicleEmbeddingText(vehicle: Tables<"vehicles">): string {
  return [
    `${vehicle.year} ${vehicle.make} ${vehicle.model} ${vehicle.trim ?? ""}`.trim(),
    `${vehicle.body_type}, ${vehicle.drivetrain}, ${vehicle.fuel_type}${vehicle.engine ? `, ${vehicle.engine}` : ""}`,
    vehicle.features.length ? `Features: ${vehicle.features.join(", ")}` : "",
    // The same trait words vague questions are read as, so meaning search speaks the catalogue's language.
    mechanicalTraits(vehicle),
    vehicle.description ?? "",
  ].filter(Boolean).join(". ");
}

/** Engine, fuel, transmission and trim traits as words ("Traits: Twin-turbo engine, Premium fuel"). */
function mechanicalTraits(vehicle: Tables<"vehicles">): string {
  const { traits } = deriveVehicleTraits({
    year: vehicle.year, model: vehicle.model, trim: vehicle.trim, engine: vehicle.engine, bodyType: vehicle.body_type, drivetrain: vehicle.drivetrain,
    fuelType: vehicle.fuel_type, transmission: vehicle.transmission, price: Number(vehicle.price), mileage: vehicle.mileage,
  });
  const words = [...traits.keys()].filter((id) => !/^(body_|drive_|price_)|^(modern|classic|low_mileage|high_mileage)$/.test(id)).map(traitLabel);
  return words.length ? `Traits: ${words.join(", ")}` : "";
}

/** Text that represents a customer's current wishes for semantic matching. */
export function profileEmbeddingText(profile: Tables<"customer_profiles">): string {
  const wants = [
    ...profile.preferred_drivetrains, ...profile.preferred_fuel_types, ...profile.preferred_makes,
    ...profile.preferred_models, ...profile.preferred_body_types,
  ];
  return [
    profile.summary ?? "",
    wants.length ? `Wants: ${wants.join(", ")}` : "",
    profile.desired_features.length ? `Features: ${profile.desired_features.join(", ")}` : "",
    profile.use_cases.length ? `Used for: ${profile.use_cases.join(", ")}` : "",
    profile.budget_max !== null ? `Budget up to $${profile.budget_max}` : "",
  ].filter(Boolean).join(". ");
}

/**
 * Embeds each source (chunking long text) and replaces its stored vectors.
 * Sources are batched into one provider call.
 */
export async function storeEmbeddings(db: Db, sources: EmbeddingSource[]): Promise<number> {
  const chunks = sources.flatMap((source) =>
    chunkText(source.text).map((content, chunkIndex) => ({ source, content, chunkIndex })),
  );
  if (chunks.length === 0) return 0;

  const model = embeddingModel();
  const BATCH = 96;
  for (let start = 0; start < chunks.length; start += BATCH) {
    const batch = chunks.slice(start, start + BATCH);
    const vectors = await embedTexts(batch.map((chunk) => chunk.content));
    const { error } = await db.from("embeddings").upsert(
      batch.map((chunk, index) => ({
        dealership_id: chunk.source.dealershipId,
        content_type: chunk.source.type,
        source_id: chunk.source.sourceId,
        chunk_index: chunk.chunkIndex,
        content: chunk.content,
        embedding: JSON.stringify(vectors[index]),
        model,
      })),
      { onConflict: "content_type,source_id,chunk_index" },
    );
    if (error) throw new Error(`Could not store embeddings: ${error.message}`);
  }

  // Remove chunks left over from a previous, longer version of the same source.
  for (const source of sources) {
    const kept = chunks.filter((chunk) => chunk.source === source).length;
    const { error } = await db.from("embeddings").delete()
      .eq("content_type", source.type).eq("source_id", source.sourceId).gte("chunk_index", kept);
    if (error) throw new Error(`Could not prune embeddings: ${error.message}`);
  }
  return chunks.length;
}
