import { readingToParam } from "@/lib/matching/traits";
import type { InsightResult } from "./types";

/**
 * The URL for showing an answer as match cards: the customers or vehicles it
 * found, limited to the vehicles the question was about, with the question
 * kept as the label and its trait reading (for vague questions) kept so the
 * cards can say why each car fits. Filters already set are kept.
 */
export function answerHref(
  pathname: string, current: URLSearchParams, question: string,
  result: Pick<InsightResult, "customers" | "vehicles" | "about" | "cardVehicleIds" | "reading">,
): string {
  const next = new URLSearchParams(current);
  for (const key of ["ids", "vehicles", "question", "page", "reading"]) next.delete(key);
  next.set("question", question);
  if (result.reading?.length) next.set("reading", readingToParam(result.reading));
  const list = (ids: string[]) => (ids.length > 0 ? ids : ["none"]).join(",");
  if (result.about !== "vehicles" && result.customers.length > 0) {
    next.set("ids", result.customers.map((customer) => customer.id).join(","));
    if (result.cardVehicleIds) next.set("vehicles", list(result.cardVehicleIds));
  } else {
    next.set("vehicles", list(result.vehicles.map((vehicle) => vehicle.id)));
  }
  return `${pathname}?${next.toString()}`;
}
