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
  useCase?: string;
  tradeIn?: string;
  intent: IntentLevel;
  timeline?: string;
  /** How the thread ended, which sets status and the closing conversation. */
  outcome: "dormant" | "waiting" | "hot" | "returned" | "talks";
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
    talks: {
      daysAgo: Math.max(spec.daysAgo - 5, 1), type: "call", direction: "inbound",
      content: `Call summary: ${first} came back after the test drive and is talking numbers. Wants a written offer this week.`,
      intent: "high",
    },
    returned: {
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
  returned: { status: "active", leadStatus: "interested" },
  talks: { status: "active", leadStatus: "in_talks" },
};

const specs: Spec[] = [
  // S7 demand gap: several customers want AWD sedans, but only a few are in stock.
  { name: ["Olivia", "Bennett"], assignedTo: "maya", daysAgo: 34, channel: "email", drivetrain: "AWD", body: "sedan", vehicles: [["Mercedes-Benz", "C-Class"]], budget: 60000, useCase: "ski trips", intent: "medium", outcome: "waiting", scenario: "S7" },
  { name: ["Hannah", "Sato"], assignedTo: "sofia", daysAgo: 72, channel: "email", drivetrain: "AWD", body: "sedan", vehicles: [["Subaru", "Impreza"], ["Audi", "S4"]], budget: 50000, tradeIn: "2016 Mazda3", intent: "medium", outcome: "dormant", scenario: "S7, S11" },
  { name: ["Chloe", "Dubois"], assignedTo: "daniel", daysAgo: 27, channel: "sms", drivetrain: "AWD", body: "sedan", fuel: "hybrid", budget: 100000, useCase: "commuting in winter", intent: "high", timeline: "this month", outcome: "hot", scenario: "S7, S8" },
  { name: ["Arjun", "Mehta"], assignedTo: "daniel", daysAgo: 19, channel: "email", drivetrain: "AWD", body: "sedan", vehicles: [["Audi", "S4"], ["Mercedes-Benz", "C-Class"]], budget: 52000, intent: "medium", outcome: "waiting", scenario: "S7" },

  // S8 high intent, not contacted recently.
  { name: ["Sarah", "O'Connor"], assignedTo: "sofia", daysAgo: 26, channel: "email", body: "convertible", vehicles: [["Chevrolet", "Corvette"]], budget: 105000, useCase: "weekend drives", intent: "high", timeline: "this month", outcome: "hot", scenario: "S8" },
  { name: ["Diego", "Fernandez"], assignedTo: "maya", daysAgo: 24, channel: "sms", body: "coupe", vehicles: [["Dodge", "Challenger"]], budget: 40000, intent: "high", timeline: "in the next two weeks", outcome: "hot", scenario: "S8" },
  { name: ["Emma", "Lawson"], assignedTo: "daniel", daysAgo: 31, channel: "email", drivetrain: "AWD", body: "sedan", vehicles: [["Mercedes-Benz", "C-Class"]], budget: 100000, tradeIn: "2018 Acura TLX", intent: "high", timeline: "before the end of the month", outcome: "hot", scenario: "S8" },

  // General background.
  { name: ["Thomas", "Reid"], assignedTo: "sofia", daysAgo: 12, channel: "email", body: "suv", drivetrain: "AWD", vehicles: [["Mercedes-Benz", "G-Class"]], budget: 270000, useCase: "the cabin road", intent: "medium", outcome: "talks" },
  { name: ["Lucas", "Martin"], assignedTo: "daniel", daysAgo: 55, channel: "email", body: "truck", drivetrain: "4x4", vehicles: [["Ram", "1500"]], budget: 110000, intent: "medium", outcome: "returned" },
  { name: ["Henry", "Clarke"], assignedTo: "maya", daysAgo: 118, channel: "email", body: "coupe", vehicles: [["Porsche", "911"]], budget: 320000, intent: "low", outcome: "dormant", scenario: "S11" },

  // Inventory coverage: someone has asked about every vehicle on the lot, so each one has at least one match.
  { name: ["Oliver", "Grant"], assignedTo: "maya", daysAgo: 41, channel: "email", body: "coupe", vehicles: [["Aston Martin", "Vanquish"]], budget: 100000, intent: "medium", outcome: "waiting" },
  { name: ["Mia", "Kowalski"], assignedTo: "daniel", daysAgo: 63, channel: "sms", body: "convertible", vehicles: [["Audi", "R8"]], budget: 150000, useCase: "summer weekends", intent: "low", outcome: "dormant" },
  { name: ["Ryan", "Patel"], assignedTo: "sofia", daysAgo: 16, channel: "email", body: "sedan", vehicles: [["BMW", "M3"]], budget: 100000, intent: "high", timeline: "in the next month", outcome: "hot" },
  { name: ["Grace", "Liu"], assignedTo: "maya", daysAgo: 22, channel: "email", drivetrain: "AWD", body: "suv", vehicles: [["Cadillac", "Escalade"]], budget: 120000, useCase: "a family of six", intent: "medium", outcome: "returned" },
  { name: ["Walter", "Briggs"], assignedTo: "daniel", daysAgo: 88, channel: "email", body: "truck", vehicles: [["Chevrolet", "C-10"], ["Chevrolet", "3100"]], budget: 150000, useCase: "car shows", intent: "medium", outcome: "dormant" },
  { name: ["Dale", "Robertson"], assignedTo: "sofia", daysAgo: 47, channel: "sms", body: "truck", vehicles: [["Chevrolet", "El Camino"], ["Chevrolet", "Silverado"]], budget: 155000, intent: "low", outcome: "waiting" },
  { name: ["Jake", "Morrison"], assignedTo: "maya", daysAgo: 36, channel: "email", body: "coupe", vehicles: [["Chevrolet", "Camaro"], ["Pontiac", "Firebird"]], budget: 160000, intent: "medium", outcome: "returned" },
  { name: ["Elena", "Rossi"], assignedTo: "daniel", daysAgo: 29, channel: "email", body: "convertible", vehicles: [["Chevrolet", "Corvette"]], budget: 210000, useCase: "road trips", intent: "medium", outcome: "waiting" },
  { name: ["Frank", "Dalton"], assignedTo: "sofia", daysAgo: 97, channel: "email", body: "coupe", vehicles: [["Chevrolet", "Corvette"]], budget: 280000, tradeIn: "1985 Corvette", intent: "low", outcome: "dormant" },
  { name: ["Victor", "Hale"], assignedTo: "manager", daysAgo: 9, channel: "email", vehicles: [["Chevrolet", "Corvette"]], budget: 450000, intent: "high", timeline: "this month", outcome: "talks" },
  { name: ["Ray", "Sullivan"], assignedTo: "maya", daysAgo: 52, channel: "sms", body: "coupe", vehicles: [["Dodge", "Charger"]], budget: 135000, intent: "medium", outcome: "waiting" },
  { name: ["Alessandro", "Conti"], assignedTo: "manager", daysAgo: 74, channel: "email", body: "coupe", vehicles: [["Ferrari", "458"]], budget: 1750000, intent: "low", outcome: "dormant" },
  { name: ["Kyle", "Bishop"], assignedTo: "daniel", daysAgo: 18, channel: "sms", vehicles: [["Ford", "Bronco"]], budget: 135000, useCase: "off-road trails", intent: "high", timeline: "before summer", outcome: "hot" },
  { name: ["Natalie", "Brooks"], assignedTo: "sofia", daysAgo: 44, channel: "email", vehicles: [["Ford", "Mustang"]], budget: 170000, intent: "medium", outcome: "returned" },
  { name: ["Curtis", "Wade"], assignedTo: "maya", daysAgo: 66, channel: "sms", body: "suv", vehicles: [["HUMMER", "H2"], ["International", "Harvester"]], budget: 90000, useCase: "hunting trips", intent: "low", outcome: "dormant" },
  { name: ["Marco", "Bellini"], assignedTo: "manager", daysAgo: 33, channel: "email", vehicles: [["Lamborghini", "Aventador"], ["Lamborghini", "Diablo"]], budget: 1150000, intent: "medium", outcome: "waiting" },
  { name: ["Sophie", "Laurent"], assignedTo: "sofia", daysAgo: 58, channel: "email", vehicles: [["Lamborghini", "Gallardo"]], budget: 290000, intent: "medium", outcome: "returned" },
  { name: ["Ian", "MacLeod"], assignedTo: "daniel", daysAgo: 39, channel: "email", vehicles: [["Land Rover", "Defender"]], budget: 185000, useCase: "the ranch", intent: "medium", outcome: "waiting" },
  { name: ["Rachel", "Green"], assignedTo: "maya", daysAgo: 21, channel: "email", drivetrain: "AWD", body: "suv", vehicles: [["Land Rover", "Range Rover"], ["Land Rover", "Range Rover Sport"]], budget: 55000, intent: "high", timeline: "in the next two weeks", outcome: "hot" },
  { name: ["Tom", "Hargreaves"], assignedTo: "sofia", daysAgo: 81, channel: "sms", vehicles: [["Lotus", "Elise"], ["Lotus", "Evora"]], budget: 125000, useCase: "track days", intent: "low", outcome: "dormant" },
  { name: ["Adrian", "Wolfe"], assignedTo: "manager", daysAgo: 14, channel: "email", vehicles: [["McLaren", "570S"], ["McLaren", "650S"], ["McLaren", "750S"]], budget: 450000, intent: "high", timeline: "this quarter", outcome: "talks" },
  { name: ["Kenji", "Tanaka"], assignedTo: "daniel", daysAgo: 49, channel: "sms", body: "coupe", vehicles: [["Nissan", "300ZX"]], budget: 25000, intent: "medium", outcome: "waiting" },
  { name: ["Lily", "Harper"], assignedTo: "maya", daysAgo: 70, channel: "email", body: "convertible", vehicles: [["Plymouth", "Prowler"]], budget: 50000, intent: "low", outcome: "dormant" },
  { name: ["Owen", "Fischer"], assignedTo: "sofia", daysAgo: 25, channel: "email", body: "convertible", vehicles: [["Porsche", "718 Spyder"]], budget: 155000, intent: "medium", outcome: "returned" },
  { name: ["Charles", "Whitmore"], assignedTo: "manager", daysAgo: 60, channel: "email", body: "coupe", vehicles: [["Porsche", "911"]], budget: 600000, intent: "medium", outcome: "waiting" },
  // S12 new-arrival demo: dormant buyers whose cars are not in stock until a demo arrival is added on the Inventory page.
  { name: ["Rachel", "Cohen"], assignedTo: "daniel", daysAgo: 83, channel: "email", drivetrain: "AWD", body: "sedan", vehicles: [["BMW", "M5"]], budget: 130000, useCase: "a fast family car for winter", intent: "medium", outcome: "dormant", scenario: "S12" },
  { name: ["Mei", "Lin"], assignedTo: "maya", daysAgo: 132, channel: "email", fuel: "electric", body: "sedan", vehicles: [["Porsche", "Taycan"]], budget: 120000, useCase: "a quiet daily commute", intent: "medium", outcome: "dormant", scenario: "S12" },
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
