import type { IntentLevel } from "@/lib/profile/aggregate";
import type { PreferenceCategory } from "@/lib/matching/normalize";
import type { Enums } from "@/types/database";

export type UserKey = "manager" | "maya" | "daniel" | "sofia";

export interface SeedPreference {
  category: PreferenceCategory;
  value: string | number;
  polarity?: "exclude";
  /** Verbatim text from the conversation that supports this preference. */
  quote: string;
}

export interface SeedConversation {
  daysAgo: number;
  type: Enums<"conversation_type">;
  direction: Enums<"conversation_direction">;
  subject?: string;
  content: string;
  preferences?: SeedPreference[];
  intent?: IntentLevel;
  timeline?: string;
  tradeIn?: boolean;
}

export interface SeedCustomer {
  key: string;
  firstName: string;
  lastName: string;
  assignedTo: UserKey;
  status: Enums<"customer_status">;
  leadStatus: Enums<"lead_status">;
  purchasedDaysAgo?: number;
  consent?: boolean;
  /** Which designed scenario (S1–S11 in the implementation plan) this customer covers. */
  scenario?: string;
  conversations: SeedConversation[];
}

export interface SeedVehicle {
  key: string;
  stockNumber: string;
  vin: string;
  year: number;
  make: string;
  model: string;
  trim: string;
  bodyType: string;
  drivetrain: string;
  fuelType: string;
  transmission: string;
  engine: string;
  mileage: number;
  price: number;
  color: string;
  imageUrl: string | null;
  features: string[];
  description: string;
  daysInInventory: number;
  status?: Enums<"vehicle_status">;
}

export interface SeedOpportunity {
  customer: string;
  vehicle: string;
  status?: Enums<"opportunity_status">;
}

/** One vehicle captured from the real dealership listing by scripts/scrape-inventory.ts. Facts only. */
export interface ScrapedVehicle {
  /** The listing's id on the source site. */
  sourceId: string;
  stockNumber: string;
  vin: string;
  year: number;
  make: string;
  model: string;
  trim: string;
  bodyType: string;
  drivetrain: string;
  fuelType: string;
  transmission: string;
  engine: string;
  mileage: number;
  price: number;
  color: string;
  /** Address of the listing's main photo on the source site, when it has one. */
  imageUrl: string | null;
}
