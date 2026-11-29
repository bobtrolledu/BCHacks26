import type { ReadingTrait } from "@/lib/matching/traits";
import type { SearchCriteria } from "@/lib/search/criteria";

export interface InsightCustomer {
  id: string;
  name: string;
  detail: string;
  /** Best current inventory match for this customer, when one exists. */
  bestMatch: { vehicleId: string; label: string; score: number; hasOpportunity: boolean } | null;
}

export interface InsightVehicle {
  id: string;
  label: string;
  detail: string;
}

export interface InsightEvidence {
  customerId: string;
  customerName: string;
  quote: string;
  conversationId: string;
}

/** A structured answer: numbers, people, vehicles, evidence and a next step. Never just a paragraph. */
export interface InsightResult {
  category: "opportunity" | "attention" | "inventory" | "query";
  title: string;
  summary: string;
  count: number;
  customers: InsightCustomer[];
  vehicles: InsightVehicle[];
  evidence: InsightEvidence[];
  suggestedAction: string;
  /** What the answer is about; "vehicles" for "which vehicles have the most demand". Older saved answers have none. */
  about?: "customers" | "vehicles";
  /** When the question names vehicle facts ("vintage", "BMW", "under $50k"): the matched vehicles that fit, so cards show only those. */
  cardVehicleIds?: string[];
  /** For a vague question: the traits it was read as, so the cards can say why each car fits. */
  reading?: ReadingTrait[];
}

export interface InsightQueryResponse {
  query: string;
  result: InsightResult;
  criteria: SearchCriteria;
  understoodAs: string[];
  notes: string[];
  /** For a vague question read as traits: the cars in stock that fit, best first, with the listing words that show why. */
  fits?: { vehicleId: string; label: string; why: string }[];
}
