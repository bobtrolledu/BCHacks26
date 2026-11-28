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
  seats: number;
  features: string[];
  description: string;
  daysInInventory: number;
  status?: Enums<"vehicle_status">;
}

export interface SeedOpportunity {
  customer: string;
  vehicle: string;
  score: number;
  status?: Enums<"opportunity_status">;
}
