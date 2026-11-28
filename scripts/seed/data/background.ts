import type { IntentLevel } from "@/lib/profile/aggregate";
import type { Enums } from "@/types/database";
import type { SeedConversation, SeedCustomer, SeedPreference, UserKey } from "./types";

/**
 * Background customers. Each is described by a short spec and expanded into a
 * realistic inquiry, a salesperson reply and a follow-up, with preferences
 * whose quotes are taken from the generated text.
 */
interface Spec {
  name: [first: string, last: string];
  assignedTo: UserKey;
  daysAgo: number;
  channel: "email" | "sms";
  drivetrain?: string;
  body?: string;
  fuel?: string;
  vehicles?: [make: string, model: string][];
  budget?: number;
  strict?: boolean;
  features?: string[];
  useCase?: string;
  tradeIn?: string;
  intent: IntentLevel;
  timeline?: string;
  /** How the thread ended, which sets status and the closing conversation. */
  outcome: "dormant" | "waiting" | "hot" | "re_engaged";
  scenario?: string;
}

const salespeople: Record<UserKey, string> = {
  manager: "Grace Thompson", maya: "Maya Chen", daniel: "Daniel Okafor", sofia: "Sofia Ramirez",
};

function article(word: string): string {
  return /^[aeiou]/i.test(word) || /^(AWD|SUV|EV|FWD|RWD)/.test(word) ? "an" : "a";
}

function money(value: number): string {
  return `$${value.toLocaleString("en-US")}`;
}

function buildInquiry(spec: Spec, index: number): SeedConversation {
  const sentences: string[] = [];
  const preferences: SeedPreference[] = [];
  const pick = <T,>(options: T[]) => options[index % options.length];

  const descriptor = [spec.drivetrain, spec.fuel, spec.body === "suv" ? "SUV" : spec.body].filter(Boolean).join(" ");
  if (descriptor) {
    const phrase = `${article(descriptor)} ${descriptor}`;
    sentences.push(pick([`I'm looking for ${phrase}.`, `We're shopping for ${phrase}.`, `I'm in the market for ${phrase}.`]));
    if (spec.drivetrain) preferences.push({ category: "drivetrain", value: spec.drivetrain, quote: phrase });
    if (spec.fuel) preferences.push({ category: "fuel_type", value: spec.fuel, quote: phrase });
    if (spec.body) preferences.push({ category: "body_type", value: spec.body, quote: phrase });
  }

  if (spec.vehicles?.length) {
    const names = spec.vehicles.map(([make, model]) => `${make} ${model}`);
    const joined = names.length > 1 ? `the ${names.slice(0, -1).join(", the ")} and the ${names.at(-1)}` : `the ${names[0]}`;
    sentences.push(pick([`I've been looking at ${joined}.`, `My shortlist is ${joined}.`, `I like ${joined}.`]));
    for (const [make, model] of spec.vehicles) {
      preferences.push({ category: "make", value: make, quote: `the ${make} ${model}` });
      preferences.push({ category: "model", value: model, quote: `the ${make} ${model}` });
    }
  }

  if (spec.budget) {
    if (spec.strict) {
      const quote = `I can't go over ${money(spec.budget)}`;
      sentences.push(`${quote}, that's firm.`);
      preferences.push({ category: "budget_max", value: spec.budget, quote });
      preferences.push({ category: "budget_flexibility", value: "strict", quote: `${quote}, that's firm` });
    } else {
      const quote = pick([`My budget is around ${money(spec.budget)}`, `I'd like to stay under ${money(spec.budget)}`, `We can spend up to ${money(spec.budget)}`]);
      sentences.push(`${quote}.`);
      preferences.push({ category: "budget_max", value: spec.budget, quote });
    }
  }

  if (spec.features?.length) {
    const joined = spec.features.join(" and ");
    const quote = pick([`It needs to have ${joined}`, `I really want ${joined}`, `Must-haves are ${joined}`]);
    sentences.push(`${quote}.`);
    for (const feature of spec.features) preferences.push({ category: "feature", value: feature, quote });
  }

  if (spec.useCase) {
    const quote = `It's mainly for ${spec.useCase}`;
    sentences.push(`${quote}.`);
    preferences.push({ category: "use_case", value: spec.useCase, quote });
  }

  if (spec.tradeIn) sentences.push(`I have a ${spec.tradeIn} to trade in.`);
  if (spec.timeline) sentences.push(`I'm hoping to buy ${spec.timeline}.`);

  const [first] = spec.name;
  const content = spec.channel === "email"
    ? `Hi,\n\n${sentences.join(" ")} Let me know what you have.\n\n${first}`
    : sentences.join(" ");

  return {
    daysAgo: spec.daysAgo, type: spec.channel, direction: "inbound",
    subject: spec.channel === "email" ? "Vehicle inquiry" : undefined,
    content, preferences, intent: spec.intent, timeline: spec.timeline, tradeIn: spec.tradeIn ? true : undefined,
  };
}

function buildThread(spec: Spec, index: number): SeedConversation[] {
  const [first] = spec.name;
  const rep = salespeople[spec.assignedTo];
  const reply: SeedConversation = {
    daysAgo: spec.daysAgo - 1, type: spec.channel, direction: "outbound",
    subject: spec.channel === "email" ? "Re: Vehicle inquiry" : undefined,
    content: `Hi ${first}, thanks for getting in touch. I don't have the right match on the lot today, but I'll watch what's coming in and reach out when something fits.\n\n${rep}`,
  };

  const closing: Record<Spec["outcome"], SeedConversation> = {
    dormant: {
      daysAgo: spec.daysAgo - 6, type: "note", direction: "internal",
      content: `${first} ${spec.name[1]}: left one voicemail, no reply. Nothing suitable in stock at the time.`,
    },
    waiting: {
      daysAgo: Math.max(spec.daysAgo - 4, 1), type: "note", direction: "internal",
      content: `${first} ${spec.name[1]} is happy to wait for the right vehicle. Check incoming inventory weekly.`,
    },
    hot: {
      daysAgo: spec.daysAgo - 2, type: "call", direction: "inbound",
      content: `Call summary: ${first} called to say they are ready to buy as soon as we find the right vehicle and asked us to move quickly.`,
      intent: "high",
    },
    re_engaged: {
      daysAgo: Math.max(spec.daysAgo - 30, 2), type: spec.channel, direction: "inbound",
      content: `Hi ${rep.split(" ")[0]}, just checking back in. Still looking, so let me know if anything new has arrived.`,
      intent: spec.intent,
    },
  };

  return [buildInquiry(spec, index), reply, closing[spec.outcome]];
}

const outcomeStatus: Record<Spec["outcome"], { status: Enums<"customer_status">; leadStatus: Enums<"lead_status"> }> = {
  dormant: { status: "dormant", leadStatus: "dormant" },
  waiting: { status: "active", leadStatus: "interested" },
  hot: { status: "active", leadStatus: "follow_up_required" },
  re_engaged: { status: "active", leadStatus: "re_engaged" },
};

const specs: Spec[] = [
  // S7 demand gap: eight customers want AWD SUVs, but few are in stock.
  { name: ["Olivia", "Bennett"], assignedTo: "maya", daysAgo: 34, channel: "email", drivetrain: "AWD", body: "suv", vehicles: [["Toyota", "RAV4"]], budget: 46000, features: ["heated seats"], useCase: "ski trips", intent: "medium", outcome: "waiting", scenario: "S7" },
  { name: ["Liam", "Tremblay"], assignedTo: "daniel", daysAgo: 48, channel: "sms", drivetrain: "AWD", body: "suv", budget: 42000, intent: "medium", outcome: "waiting", scenario: "S7" },
  { name: ["Hannah", "Sato"], assignedTo: "sofia", daysAgo: 72, channel: "email", drivetrain: "AWD", body: "suv", vehicles: [["Subaru", "Forester"], ["Toyota", "RAV4"]], budget: 45000, tradeIn: "2016 Mazda3", intent: "medium", outcome: "dormant", scenario: "S7, S11" },
  { name: ["Ethan", "Wright"], assignedTo: "maya", daysAgo: 95, channel: "email", drivetrain: "AWD", body: "suv", vehicles: [["Honda", "CR-V"]], budget: 40000, features: ["apple carplay"], intent: "low", outcome: "dormant", scenario: "S7, S11" },
  { name: ["Chloe", "Dubois"], assignedTo: "daniel", daysAgo: 27, channel: "sms", drivetrain: "AWD", body: "suv", fuel: "hybrid", budget: 48000, useCase: "commuting in winter", intent: "high", timeline: "this month", outcome: "hot", scenario: "S7, S8" },
  { name: ["Noah", "Petrov"], assignedTo: "sofia", daysAgo: 58, channel: "email", drivetrain: "AWD", body: "suv", vehicles: [["Mazda", "CX-5"]], budget: 38000, strict: true, intent: "medium", outcome: "waiting", scenario: "S7" },
  { name: ["Grace", "Morales"], assignedTo: "maya", daysAgo: 110, channel: "email", drivetrain: "AWD", body: "suv", budget: 90000, vehicles: [["BMW", "X5"]], features: ["panoramic sunroof"], intent: "medium", outcome: "dormant", scenario: "S7, S11" },
  { name: ["Arjun", "Mehta"], assignedTo: "daniel", daysAgo: 19, channel: "email", drivetrain: "AWD", body: "suv", vehicles: [["Hyundai", "Tucson"], ["Kia", "Sportage"]], budget: 41000, intent: "medium", outcome: "waiting", scenario: "S7" },

  // S8 high intent, not contacted recently.
  { name: ["Sarah", "O'Connor"], assignedTo: "sofia", daysAgo: 26, channel: "email", fuel: "hybrid", body: "sedan", vehicles: [["Toyota", "Camry"]], budget: 40000, useCase: "a long daily commute", intent: "high", timeline: "this month", outcome: "hot", scenario: "S8" },
  { name: ["Diego", "Fernandez"], assignedTo: "maya", daysAgo: 24, channel: "sms", body: "hatchback", vehicles: [["Honda", "Civic"]], budget: 32000, intent: "high", timeline: "in the next two weeks", outcome: "hot", scenario: "S8" },
  { name: ["Emma", "Lawson"], assignedTo: "daniel", daysAgo: 31, channel: "email", drivetrain: "AWD", body: "sedan", vehicles: [["Mercedes-Benz", "C 300"]], budget: 58000, features: ["panoramic sunroof"], tradeIn: "2018 Acura TLX", intent: "high", timeline: "before the end of the month", outcome: "hot", scenario: "S8" },

  // S11 dormant for 60+ days.
  { name: ["Victor", "Hughes"], assignedTo: "sofia", daysAgo: 88, channel: "email", body: "coupe", vehicles: [["Ford", "Mustang"]], budget: 55000, features: ["a manual transmission"], intent: "medium", outcome: "dormant", scenario: "S11" },
  { name: ["Mei", "Lin"], assignedTo: "maya", daysAgo: 132, channel: "email", fuel: "electric", body: "sedan", vehicles: [["Tesla", "Model 3"]], budget: 50000, intent: "medium", outcome: "dormant", scenario: "S11" },
  { name: ["Robert", "Gagnon"], assignedTo: "daniel", daysAgo: 76, channel: "sms", drivetrain: "4x4", body: "truck", vehicles: [["Ford", "F-150"]], budget: 60000, features: ["a tow package"], useCase: "towing a camper", intent: "medium", outcome: "dormant", scenario: "S11" },
  { name: ["Isabelle", "Roy"], assignedTo: "sofia", daysAgo: 104, channel: "email", body: "hatchback", vehicles: [["Volkswagen", "Golf GTI"]], budget: 40000, intent: "low", outcome: "dormant", scenario: "S11" },
  { name: ["Samuel", "Osei"], assignedTo: "maya", daysAgo: 67, channel: "email", body: "sedan", vehicles: [["Honda", "Accord"]], budget: 35000, features: ["heated seats"], tradeIn: "2015 Honda Civic", intent: "medium", outcome: "dormant", scenario: "S11" },
  { name: ["Julia", "Novak"], assignedTo: "daniel", daysAgo: 145, channel: "email", fuel: "electric", body: "hatchback", budget: 35000, useCase: "city driving", intent: "low", outcome: "dormant", scenario: "S11" },

  // General background.
  { name: ["Thomas", "Reid"], assignedTo: "sofia", daysAgo: 12, channel: "email", body: "wagon", drivetrain: "AWD", vehicles: [["Subaru", "Outback"]], budget: 42000, useCase: "camping with two dogs", intent: "medium", outcome: "waiting" },
  { name: ["Amara", "Nwosu"], assignedTo: "maya", daysAgo: 44, channel: "sms", body: "sedan", budget: 27000, strict: true, useCase: "my first car", intent: "medium", outcome: "waiting" },
  { name: ["Lucas", "Martin"], assignedTo: "daniel", daysAgo: 55, channel: "email", body: "truck", drivetrain: "4x4", vehicles: [["Chevrolet", "Silverado 1500"]], budget: 47000, intent: "medium", outcome: "re_engaged" },
  { name: ["Sophie", "Bergeron"], assignedTo: "sofia", daysAgo: 62, channel: "email", fuel: "hybrid", body: "minivan", vehicles: [["Toyota", "Sienna"]], budget: 47000, features: ["8 seats"], useCase: "carpooling", intent: "medium", outcome: "re_engaged" },
  { name: ["Kevin", "Zhang"], assignedTo: "maya", daysAgo: 17, channel: "email", drivetrain: "AWD", body: "hatchback", vehicles: [["Audi", "S5"]], budget: 65000, features: ["adaptive cruise control"], intent: "medium", outcome: "waiting" },
  { name: ["Rachel", "Cohen"], assignedTo: "daniel", daysAgo: 83, channel: "email", body: "sedan", drivetrain: "AWD", vehicles: [["Audi", "A4"]], budget: 48000, intent: "medium", outcome: "dormant", scenario: "S11" },
  { name: ["Omar", "Haddad"], assignedTo: "sofia", daysAgo: 36, channel: "sms", body: "sedan", vehicles: [["Toyota", "Corolla"]], budget: 27000, useCase: "commuting", intent: "medium", outcome: "waiting" },
  { name: ["Claire", "Anderson"], assignedTo: "maya", daysAgo: 51, channel: "email", body: "convertible", budget: 40000, features: ["a manual transmission"], useCase: "summer weekends", intent: "low", outcome: "waiting" },
  { name: ["Peter", "Kowalski"], assignedTo: "daniel", daysAgo: 9, channel: "email", fuel: "electric", budget: 50000, features: ["fast charging"], intent: "medium", outcome: "waiting" },
  { name: ["Fatima", "Al-Sayed"], assignedTo: "sofia", daysAgo: 22, channel: "email", body: "minivan", budget: 48000, features: ["sliding doors"], useCase: "a family of six", intent: "high", timeline: "within the month", outcome: "hot", scenario: "S8" },
  { name: ["Henry", "Clarke"], assignedTo: "maya", daysAgo: 118, channel: "email", body: "coupe", vehicles: [["Porsche", "911"]], budget: 150000, intent: "low", outcome: "dormant", scenario: "S11" },
];

export const backgroundCustomers: SeedCustomer[] = specs.map((spec, index) => ({
  key: `${spec.name[0]}-${spec.name[1]}`.toLowerCase().replace(/[^a-z-]/g, ""),
  firstName: spec.name[0],
  lastName: spec.name[1],
  assignedTo: spec.assignedTo,
  ...outcomeStatus[spec.outcome],
  scenario: spec.scenario,
  conversations: buildThread(spec, index),
}));
