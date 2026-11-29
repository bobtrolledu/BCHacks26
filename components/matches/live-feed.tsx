"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

const REFRESH_MS = 10_000;
const MIN_VISIT_MS = 1_000;

/**
 * Keeps the New matches page live: re-fetches it every few seconds while the
 * tab is visible, and tells the server the feed was seen when the manager
 * leaves (so the sidebar count resets, but cards stay highlighted while they look).
 * Mounted from the page's layout, which stays put while filters change.
 */
export function LiveFeed() {
  const router = useRouter();

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, REFRESH_MS);
    const mountedAt = Date.now();
    const markSeen = () => navigator.sendBeacon("/api/matches/seen");
    window.addEventListener("pagehide", markSeen);
    return () => {
      clearInterval(timer);
      window.removeEventListener("pagehide", markSeen);
      // React's development double-mount runs this cleanup straight away; only a real departure marks the feed seen.
      if (Date.now() - mountedAt > MIN_VISIT_MS) markSeen();
    };
  }, [router]);

  return null;
}
