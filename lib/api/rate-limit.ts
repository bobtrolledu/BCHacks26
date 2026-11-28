import "server-only";

const windows = new Map<string, { startedAt: number; count: number }>();
const MAX_TRACKED = 5000;

/**
 * Allows up to `limit` calls per `windowMs` for a key (for example an IP
 * address). Counts live in this server process only, which is enough to stop a
 * single visitor hammering a public endpoint; a multi-instance deployment
 * would need a shared store.
 */
export function allowRequest(key: string, limit: number, windowMs: number, now: number = Date.now()): boolean {
  const current = windows.get(key);
  if (!current || now - current.startedAt >= windowMs) {
    if (windows.size >= MAX_TRACKED) windows.clear();
    windows.set(key, { startedAt: now, count: 1 });
    return true;
  }
  current.count += 1;
  return current.count <= limit;
}

/** Best available identifier for the caller of a public endpoint. */
export function clientKey(request: Request): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}
