import { NextResponse } from "next/server";
import { jsonError, parseBody, serverError } from "@/lib/api/respond";
import { allowRequest, clientKey } from "@/lib/api/rate-limit";
import { shopperProfileSchema } from "@/lib/marketplace/profile";
import { recommendVehicles } from "@/lib/marketplace/recommend";

const SEARCHES_PER_MINUTE = 12;
const MAX_BODY_BYTES = 8_000;

/**
 * Recommends available vehicles for what a visitor describes. Public: no
 * account is needed to look, and nothing about the visitor is stored. Saving a
 * profile is a separate step that requires a customer account.
 */
export async function POST(request: Request) {
  if (Number(request.headers.get("content-length")) > MAX_BODY_BYTES) return jsonError(413, "That request is too large.");
  if (!allowRequest(`shop-search:${clientKey(request)}`, SEARCHES_PER_MINUTE, 60_000)) {
    return jsonError(429, "Too many searches. Please wait a minute and try again.");
  }
  const body = await parseBody(request, shopperProfileSchema);
  if (!body.ok) return body.response;

  try {
    return NextResponse.json(await recommendVehicles(body.value), { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    return serverError("shop.search", error);
  }
}
