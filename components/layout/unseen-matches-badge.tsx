"use client";

import { useEffect, useState } from "react";

const POLL_MS = 20_000;
/** After leaving the page, wait for the "seen" beacon to land before counting again. */
const AFTER_LEAVE_MS = 1_500;

/** Count of match events the manager has not seen, next to "New matches" in the nav. Hidden while on that page. */
export function UnseenMatchesBadge({ onPage }: { onPage: boolean }) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (onPage) return;
    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/matches/unseen", { cache: "no-store" });
        if (!response.ok) return;
        const body = (await response.json()) as { count?: unknown };
        if (!cancelled && typeof body.count === "number") setCount(body.count);
      } catch {
        // Offline or signed out: keep the last count; the next poll tries again.
      }
    };
    const first = setTimeout(load, AFTER_LEAVE_MS);
    const timer = setInterval(load, POLL_MS);
    return () => {
      cancelled = true;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [onPage]);

  if (onPage || count === 0) return null;
  return (
    <span className="ml-auto rounded-full bg-primary px-2 py-0.5 text-xs font-semibold tabular-nums text-primary-foreground" aria-label={`${count} unseen`}>
      {count > 99 ? "99+" : count}
    </span>
  );
}
