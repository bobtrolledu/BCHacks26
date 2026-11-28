import type { SeedCustomer } from "./types";

/**
 * Hand-designed customers. Each one covers a scenario from the implementation
 * plan (S1–S11) and doubles as a test case for matching and search.
 */
export const designedCustomers: SeedCustomer[] = [
  {
    key: "james", firstName: "James", lastName: "Miller", assignedTo: "maya", status: "dormant", leadStatus: "dormant",
    scenario: "S1 core demo: AWD performance sedan, matched by the new M340i",
    conversations: [
      {
        daysAgo: 92, type: "email", direction: "inbound", subject: "Looking for a sporty AWD sedan",
        content:
          "Hi, I'm in the market for a sporty AWD sedan, something with real performance and not just an appearance package. I've been cross-shopping the BMW 3 Series and the Audi S4. My budget is around $80,000 all in. I'd also want adaptive cruise control for my highway commute. I have a 2019 Audi A4 that I'd like to trade in. Do you have anything like that coming in?\n\nThanks,\nJames Miller",
        preferences: [
          { category: "body_type", value: "sedan", quote: "a sporty AWD sedan" },
          { category: "drivetrain", value: "AWD", quote: "a sporty AWD sedan" },
          { category: "use_case", value: "performance", quote: "something with real performance" },
          { category: "make", value: "BMW", quote: "the BMW 3 Series" },
          { category: "make", value: "Audi", quote: "the Audi S4" },
          { category: "budget_max", value: 80000, quote: "My budget is around $80,000 all in" },
          { category: "feature", value: "adaptive cruise control", quote: "I'd also want adaptive cruise control" },
        ],
        intent: "medium", tradeIn: true,
      },
      {
        daysAgo: 90, type: "email", direction: "outbound", subject: "Re: Looking for a sporty AWD sedan",
        content:
          "Hi James, thanks for reaching out. We don't have an M340i or S4 on the lot right now, but both come through fairly often. I'll watch our incoming inventory and reach out as soon as one lands. Happy to appraise your A4 any time.\n\nMaya Chen\nCascade Auto Group",
      },
      {
        daysAgo: 85, type: "call", direction: "inbound",
        content:
          "Call summary: James called back. He says he's not in a rush and is happy to wait three to six months for the right car. He'd take an M340i over anything else if one shows up. He was clear that he's not interested in an SUV, even a fast one. Still plans to trade in the A4.",
        preferences: [
          { category: "model", value: "M340i", quote: "He'd take an M340i over anything else" },
          { category: "body_type", value: "suv", polarity: "exclude", quote: "he's not interested in an SUV" },
        ],
        intent: "medium", timeline: "3-6 months", tradeIn: true,
      },
      {
        daysAgo: 84, type: "note", direction: "internal",
        content: "No matching inventory for James Miller right now. Nothing AWD and sporty under his budget. Revisit when new sedans arrive.",
      },
    ],
  },
  {
    key: "priya", firstName: "Priya", lastName: "Shah", assignedTo: "daniel", status: "active", leadStatus: "interested",
    scenario: "S2 contradiction: wanted an SUV, later said sedans only",
    conversations: [
      {
        daysAgo: 125, type: "email", direction: "inbound", subject: "Compact SUV options",
        content:
          "Hello, I'm looking for a compact SUV, mostly for hauling camping gear on weekends. I've been reading about the Honda CR-V and Toyota RAV4. I'd like to keep it under $45,000. What do you have?\n\nPriya",
        preferences: [
          { category: "body_type", value: "suv", quote: "a compact SUV" },
          { category: "make", value: "Honda", quote: "the Honda CR-V" },
          { category: "make", value: "Toyota", quote: "Toyota RAV4" },
          { category: "budget_max", value: 45000, quote: "I'd like to keep it under $45,000" },
          { category: "use_case", value: "hauling camping gear", quote: "hauling camping gear on weekends" },
        ],
        intent: "medium",
      },
      {
        daysAgo: 122, type: "email", direction: "outbound", subject: "Re: Compact SUV options",
        content: "Hi Priya, we have a couple of compact SUVs arriving next month. I'll send details when they're in.\n\nDaniel Okafor",
      },
      {
        daysAgo: 21, type: "sms", direction: "inbound",
        content:
          "Hi Daniel, change of plans. We bought a second car for hauling stuff, so it's actually only sedans now for me. Something comfortable and quiet, a Lexus ES would be ideal. No SUVs. Budget is now up to $52,000.",
        preferences: [
          { category: "body_type", value: "sedan", quote: "it's actually only sedans now for me" },
          { category: "body_type", value: "suv", polarity: "exclude", quote: "No SUVs" },
          { category: "make", value: "Lexus", quote: "a Lexus ES would be ideal" },
          { category: "model", value: "ES", quote: "a Lexus ES would be ideal" },
          { category: "feature", value: "quiet cabin", quote: "Something comfortable and quiet" },
          { category: "budget_max", value: 52000, quote: "Budget is now up to $52,000" },
        ],
        intent: "medium",
      },
      { daysAgo: 20, type: "sms", direction: "outbound", content: "Got it Priya, sedans only. I'll keep an eye out for a clean ES for you." },
    ],
  },
  {
    key: "tunde", firstName: "Tunde", lastName: "Adeyemi", assignedTo: "sofia", status: "active", leadStatus: "interested",
    scenario: "S3 explicit exclusion: no SUVs, needs a minivan",
    conversations: [
      {
        daysAgo: 30, type: "email", direction: "inbound", subject: "Family vehicle with 8 seats",
        content:
          "Hi there, we have three kids and often drive their grandparents too, so we need 8 seats. Absolutely no SUVs. My wife finds them hard to load the kids into, and we want sliding doors, so it has to be a minivan. Our budget is about $50,000. We'd prefer a Honda or a Toyota. We'd like to have something before school starts next month.\n\nTunde Adeyemi",
        preferences: [
          { category: "feature", value: "8 seats", quote: "we need 8 seats" },
          { category: "body_type", value: "suv", polarity: "exclude", quote: "Absolutely no SUVs" },
          { category: "feature", value: "sliding doors", quote: "we want sliding doors" },
          { category: "body_type", value: "minivan", quote: "it has to be a minivan" },
          { category: "budget_max", value: 50000, quote: "Our budget is about $50,000" },
          { category: "make", value: "Honda", quote: "We'd prefer a Honda or a Toyota" },
          { category: "make", value: "Toyota", quote: "We'd prefer a Honda or a Toyota" },
          { category: "use_case", value: "family", quote: "we have three kids" },
        ],
        intent: "high", timeline: "within 1 month",
      },
      {
        daysAgo: 29, type: "email", direction: "outbound", subject: "Re: Family vehicle with 8 seats",
        content: "Hi Tunde, understood, minivans only. I'll check what we have and what's arriving and get back to you this week.\n\nSofia Ramirez",
      },
    ],
  },
  {
    key: "marcus", firstName: "Marcus", lastName: "Lindqvist", assignedTo: "maya", status: "dormant", leadStatus: "follow_up_required",
    scenario: "S4 postponed purchase: Porsche 911 after a Q1 bonus",
    conversations: [
      {
        daysAgo: 150, type: "email", direction: "inbound", subject: "Porsche 911",
        content:
          "Hi, I've wanted a Porsche 911 for years and I'm finally in a position to buy one. I'm after a 911 Carrera, 2020 or newer, ideally with Sport Chrono. I can spend up to $140,000. Clean history matters more to me than colour.\n\nMarcus Lindqvist",
        preferences: [
          { category: "make", value: "Porsche", quote: "a Porsche 911" },
          { category: "model", value: "911", quote: "a 911 Carrera" },
          { category: "year_min", value: 2020, quote: "2020 or newer" },
          { category: "feature", value: "sport chrono package", quote: "ideally with Sport Chrono" },
          { category: "budget_max", value: 140000, quote: "I can spend up to $140,000" },
        ],
        intent: "high",
      },
      {
        daysAgo: 148, type: "email", direction: "outbound", subject: "Re: Porsche 911",
        content: "Hi Marcus, great choice. We see a few Carreras a year. I'll call you the moment a clean one arrives.\n\nMaya Chen",
      },
      {
        daysAgo: 140, type: "call", direction: "inbound",
        content:
          "Call summary: Marcus called to say he's postponing the purchase until his Q1 bonus comes through. He still wants a 911 and asked us to call him when a clean Carrera shows up.",
        intent: "medium", timeline: "postponed until Q1 bonus",
      },
    ],
  },
  {
    key: "greg", firstName: "Greg", lastName: "Novak", assignedTo: "daniel", status: "active", leadStatus: "interested",
    scenario: "S5 flexible budget: Tacoma slightly over his target",
    conversations: [
      {
        daysAgo: 40, type: "email", direction: "inbound", subject: "Tacoma 4x4",
        content:
          "Hi, I'm looking for a Toyota Tacoma with 4x4 for towing my boat. I'd like to stay around $45,000 but I could stretch a bit for the right truck. A tow package is a must.\n\nGreg",
        preferences: [
          { category: "make", value: "Toyota", quote: "a Toyota Tacoma" },
          { category: "model", value: "Tacoma", quote: "a Toyota Tacoma" },
          { category: "body_type", value: "truck", quote: "the right truck" },
          { category: "drivetrain", value: "4x4", quote: "with 4x4" },
          { category: "budget_max", value: 45000, quote: "I'd like to stay around $45,000" },
          { category: "budget_flexibility", value: "flexible", quote: "I could stretch a bit for the right truck" },
          { category: "feature", value: "tow package", quote: "A tow package is a must" },
          { category: "use_case", value: "towing", quote: "for towing my boat" },
        ],
        intent: "medium",
      },
      { daysAgo: 39, type: "email", direction: "outbound", subject: "Re: Tacoma 4x4", content: "Hi Greg, no Tacomas today but they move quickly. I'll let you know when the next one arrives.\n\nDaniel Okafor" },
    ],
  },
  {
    key: "helen", firstName: "Helen", lastName: "Brandt", assignedTo: "sofia", status: "active", leadStatus: "interested",
    scenario: "S5 strict budget: same Tacoma is over her hard limit",
    conversations: [
      {
        daysAgo: 38, type: "email", direction: "inbound", subject: "Tacoma",
        content:
          "Hello, I want a Tacoma with 4x4 for the cabin road. $45,000 is my hard limit, not a dollar more, taxes aside. Please only contact me about trucks at or under that.\n\nHelen Brandt",
        preferences: [
          { category: "model", value: "Tacoma", quote: "I want a Tacoma" },
          { category: "body_type", value: "truck", quote: "only contact me about trucks" },
          { category: "drivetrain", value: "4x4", quote: "with 4x4" },
          { category: "budget_max", value: 45000, quote: "$45,000 is my hard limit" },
          { category: "budget_flexibility", value: "strict", quote: "my hard limit, not a dollar more" },
        ],
        intent: "medium",
      },
      { daysAgo: 37, type: "email", direction: "outbound", subject: "Re: Tacoma", content: "Hi Helen, noted on the $45,000 limit. I'll only reach out with trucks that fit.\n\nSofia Ramirez" },
    ],
  },
  {
    key: "aisha", firstName: "Aisha", lastName: "Rahman", assignedTo: "maya", status: "dormant", leadStatus: "dormant", consent: true,
    scenario: "S6 EV buyer: matches the aging Ioniq 5",
    conversations: [
      {
        daysAgo: 70, type: "email", direction: "inbound", subject: "Electric crossover",
        content:
          "Hi, we're ready to go electric. I'm interested in an electric SUV like the Hyundai Ioniq 5 or the Tesla Model Y. We need at least 400 km of range for trips to Kelowna, and we already have a home charger installed. Our budget is up to $55,000. You're welcome to email me directly when something comes in.\n\nAisha Rahman",
        preferences: [
          { category: "fuel_type", value: "electric", quote: "an electric SUV" },
          { category: "body_type", value: "suv", quote: "an electric SUV" },
          { category: "make", value: "Hyundai", quote: "the Hyundai Ioniq 5" },
          { category: "model", value: "Ioniq 5", quote: "the Hyundai Ioniq 5" },
          { category: "make", value: "Tesla", quote: "the Tesla Model Y" },
          { category: "feature", value: "long range battery", quote: "at least 400 km of range" },
          { category: "budget_max", value: 55000, quote: "Our budget is up to $55,000" },
        ],
        intent: "high",
      },
      { daysAgo: 69, type: "email", direction: "outbound", subject: "Re: Electric crossover", content: "Hi Aisha, thanks for the note. I'll put together some options and email you.\n\nMaya Chen" },
      { daysAgo: 68, type: "note", direction: "internal", content: "Aisha Rahman: meant to send EV options, got pulled onto month-end deliveries. Needs follow-up." },
    ],
  },
  {
    key: "laura", firstName: "Laura", lastName: "Kim", assignedTo: "daniel", status: "purchased", leadStatus: "converted", purchasedDaysAgo: 28,
    scenario: "S9 negative control: already purchased, must never be matched",
    conversations: [
      {
        daysAgo: 50, type: "email", direction: "inbound", subject: "AWD SUV under 40k",
        content: "Hi, I'm looking for an AWD SUV for under $40,000. A used RAV4 would be perfect.\n\nLaura",
        preferences: [
          { category: "drivetrain", value: "AWD", quote: "an AWD SUV" },
          { category: "body_type", value: "suv", quote: "an AWD SUV" },
          { category: "budget_max", value: 40000, quote: "for under $40,000" },
          { category: "model", value: "RAV4", quote: "A used RAV4 would be perfect" },
        ],
        intent: "high",
      },
      { daysAgo: 28, type: "note", direction: "internal", content: "Laura Kim purchased the 2022 Toyota RAV4 LE. Delivered today. Very happy." },
    ],
  },
  {
    key: "ben", firstName: "Ben", lastName: "Carter", assignedTo: "sofia", status: "active", leadStatus: "new",
    scenario: "S10 vague browser: nothing specific stated, nothing should be invented",
    conversations: [
      {
        daysAgo: 15, type: "sms", direction: "inbound",
        content: "Hey, just browsing for now. No idea what I want yet. Might stop by sometime.",
        intent: "low",
      },
      { daysAgo: 15, type: "sms", direction: "outbound", content: "No problem Ben, come by any time and we'll walk the lot together." },
    ],
  },
  {
    key: "nora", firstName: "Nora", lastName: "Fitzgerald", assignedTo: "daniel", status: "lost", leadStatus: "lost",
    scenario: "Lost lead: bought elsewhere",
    conversations: [
      {
        daysAgo: 100, type: "email", direction: "inbound", subject: "Mazda convertible",
        content: "Hi, do you have any Mazda MX-5 convertibles with a manual transmission? Budget is around $38,000.\n\nNora",
        preferences: [
          { category: "make", value: "Mazda", quote: "Mazda MX-5 convertibles" },
          { category: "model", value: "MX-5", quote: "Mazda MX-5 convertibles" },
          { category: "body_type", value: "convertible", quote: "Mazda MX-5 convertibles" },
          { category: "transmission", value: "manual", quote: "with a manual transmission" },
          { category: "budget_max", value: 38000, quote: "Budget is around $38,000" },
        ],
        intent: "medium",
      },
      { daysAgo: 80, type: "call", direction: "inbound", content: "Call summary: Nora let us know she bought an MX-5 from a private seller. Closing the lead." },
    ],
  },
];
