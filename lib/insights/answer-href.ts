import type { InsightResult } from "./types";

/**
 * The URL for showing an answer as match cards: the customers or vehicles it
 * found, limited to the vehicles the question was about, with the question
 * kept as the label. Filters already set are kept.
 */
export function answerHref(
  pathname: string, current: URLSearchParams, question: string,
  result: Pick<InsightResult, "customers" | "vehicles" | "about" | "cardVehicleIds">,
): string {
  const next = new URLSearchParams(current);
  for (const key of ["ids", "vehicles", "question", "page"]) next.delete(key);
  next.set("question", question);
  const list = (ids: string[]) => (ids.length > 0 ? ids : ["none"]).join(",");
  if (result.about !== "vehicles" && result.customers.length > 0) {
    next.set("ids", result.customers.map((customer) => customer.id).join(","));
    if (result.cardVehicleIds) next.set("vehicles", list(result.cardVehicleIds));
  } else {
    next.set("vehicles", list(result.vehicles.map((vehicle) => vehicle.id)));
  }
  return `${pathname}?${next.toString()}`;
}
