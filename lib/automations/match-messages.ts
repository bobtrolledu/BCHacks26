import { MATCH_THRESHOLDS } from "@/lib/matching/weights";
import type { Enums } from "@/types/database";

/** The words shown for a fit score. Managers see tiers, never raw numbers (D40). */
export function tierLabel(score: number): string {
  return score >= MATCH_THRESHOLDS.strong ? "Strong match" : score >= MATCH_THRESHOLDS.good ? "Good match" : "Possible match";
}

export interface MatchMessage {
  title: string;
  body: string;
}

/** Notification text for a customer matched to a vehicle; `justArrived` when the vehicle was just added. */
export function vehicleArrivalMessage(customerName: string, vehicleLabel: string, score: number, justArrived: boolean = true): MatchMessage {
  return {
    title: `New match for ${customerName}`,
    body: `The ${vehicleLabel}${justArrived ? " just arrived" : " is in stock"}: ${tierLabel(score).toLowerCase()} for what they asked for.`,
  };
}

/**
 * Notification text for a customer who signed up or changed what they want,
 * summarizing every new match in one message. `matches` must be best first.
 */
export function customerMatchesMessage(
  customerName: string,
  trigger: Exclude<Enums<"match_trigger">, "vehicle_added">,
  matches: { vehicleLabel: string; score: number }[],
): MatchMessage {
  const who = trigger === "customer_signed_up" ? `New customer ${customerName}` : `${customerName} updated what they want and`;
  const count = matches.length;
  const best = matches[0];
  return {
    title: `${who} ${trigger === "customer_signed_up" ? "has" : "now has"} ${count} ${count === 1 ? "match" : "matches"} in stock`,
    body: best ? `Best: the ${best.vehicleLabel} (${tierLabel(best.score).toLowerCase()}).` : "Nothing in stock fits yet.",
  };
}
