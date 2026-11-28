import { NextResponse } from "next/server";
import { jsonError, serverError } from "@/lib/api/respond";
import { getShopperSession } from "@/lib/marketplace/server";

/** Searches opt-in, available vehicle listings using the signed-in guest profile embedding. */
export async function POST() {
  try {
    const session = await getShopperSession(false);
    if (!session) return jsonError(401, "Save a shopper profile before searching.");

    const { data, error } = await session.db.rpc("search_marketplace_vehicles", {
      match_count: 24,
      min_similarity: 0.25,
    });
    if (error?.message.includes("rate limit exceeded")) {
      return jsonError(429, "Search limit reached. Please wait a minute and try again.");
    }
    if (error?.message.includes("shopper profile not found")) {
      return jsonError(401, "Your saved profile is no longer available. Please save it again.");
    }
    if (error) throw new Error(`Could not search public listings: ${error.message}`);
    return NextResponse.json({ vehicles: data }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return serverError("marketplace.search", error);
  }
}
