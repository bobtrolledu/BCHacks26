import { NextResponse } from "next/server";
import { jsonError, serverError } from "@/lib/api/respond";
import { guestProfileEmbeddingText, guestProfileSchema } from "@/lib/marketplace/profile";
import { embedShopperProfile, getShopperSession } from "@/lib/marketplace/server";

const PROFILE_LIFETIME_MS = 365 * 24 * 60 * 60 * 1000;

/** Returns the profile associated with this browser's anonymous auth identity. */
export async function GET() {
  try {
    const { db, ownerId } = await getShopperSession();
    const { data, error } = await db.from("shopper_profiles")
      .select("name, needs, max_price, body_type, drivetrain")
      .eq("owner_id", ownerId)
      .gt("expires_at", new Date().toISOString())
      .maybeSingle();
    if (error) throw new Error(`Could not load shopper profile: ${error.message}`);
    return NextResponse.json({
      profile: data ? {
        name: data.name,
        needs: data.needs,
        maxPrice: data.max_price,
        bodyType: data.body_type,
        drivetrain: data.drivetrain,
      } : null,
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return serverError("marketplace.profile.load", error);
  }
}

/** Creates or updates the browser's profile without an interactive sign-in. */
export async function PUT(request: Request) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > 8_000) {
    return jsonError(413, "Profile request is too large.");
  }
  const reader = request.body?.getReader();
  if (!reader) return jsonError(400, "Request body could not be read.");
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > 8_000) {
        await reader.cancel();
        return jsonError(413, "Profile request is too large.");
      }
      chunks.push(value);
    }
  } catch {
    return jsonError(400, "Request body could not be read.");
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  let input: unknown;
  try {
    input = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return jsonError(400, "Request body must be valid JSON.");
  }
  const parsed = guestProfileSchema.safeParse(input);
  if (!parsed.success) {
    return jsonError(400, "Some fields are invalid.", parsed.error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`));
  }

  try {
    const { db, ownerId } = await getShopperSession();
    const { data: allowed, error: limitError } = await db.rpc("consume_marketplace_rate_limit");
    if (limitError) throw new Error(`Could not check marketplace rate limit: ${limitError.message}`);
    if (!allowed) return jsonError(429, "Too many profile updates. Please wait a minute and try again.");

    const embedding = await embedShopperProfile(guestProfileEmbeddingText(parsed.data));
    const { error } = await db.from("shopper_profiles").upsert({
      owner_id: ownerId,
      name: parsed.data.name,
      needs: parsed.data.needs,
      max_price: parsed.data.maxPrice,
      body_type: parsed.data.bodyType,
      drivetrain: parsed.data.drivetrain,
      embedding: JSON.stringify(embedding),
      expires_at: new Date(Date.now() + PROFILE_LIFETIME_MS).toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "owner_id" });
    if (error) throw new Error(`Could not save shopper profile: ${error.message}`);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return serverError("marketplace.profile.save", error);
  }
}

/** Deletes the shopper's profile while retaining the anonymous browser session. */
export async function DELETE() {
  try {
    const session = await getShopperSession(false);
    if (!session) return NextResponse.json({ ok: true });
    const { data: allowed, error: limitError } = await session.db.rpc("consume_marketplace_rate_limit");
    if (limitError) throw new Error(`Could not check marketplace rate limit: ${limitError.message}`);
    if (!allowed) return jsonError(429, "Too many profile requests. Please wait a minute and try again.");

    const { error } = await session.db.from("shopper_profiles").delete().eq("owner_id", session.ownerId);
    if (error) throw new Error(`Could not delete shopper profile: ${error.message}`);
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return serverError("marketplace.profile.delete", error);
  }
}
