import type { SeedCustomer } from "./types";

/**
 * Hand-designed customers. Each one covers a scenario from the implementation
 * plan (S1–S11) and doubles as a test case for matching and search. The people
 * and conversations are invented; the vehicles they end up matched to are real
 * listings from scripts/seed/data/inventory.json.
 */
export const designedCustomers: SeedCustomer[] = [
  {
    key: "james", firstName: "James", lastName: "Miller", assignedTo: "maya", status: "dormant", leadStatus: "dormant",
    scenario: "S1 core demo: AWD performance sedan, matched by the Mercedes-AMG C 63",
    conversations: [
      {
        daysAgo: 92, type: "email", direction: "inbound", subject: "Looking for a sporty AWD sedan",
        content:
          "Hi, I'm in the market for a sporty AWD sedan, something with real performance and not just an appearance package. I've been cross-shopping the BMW M3 and the Mercedes-AMG C 63. My budget is around $100,000 all in. I have a 2019 Audi S4 that I'd like to trade in. Do you have anything like that coming in?\n\nThanks,\nJames Miller",
        preferences: [
          { category: "body_type", value: "sedan", quote: "a sporty AWD sedan" },
          { category: "drivetrain", value: "AWD", quote: "a sporty AWD sedan" },
          { category: "use_case", value: "performance", quote: "something with real performance" },
          { category: "make", value: "BMW", quote: "the BMW M3" },
          { category: "make", value: "Mercedes-Benz", quote: "the Mercedes-AMG C 63" },
          { category: "budget_max", value: 100000, quote: "My budget is around $100,000 all in" },
        ],
        intent: "medium", tradeIn: true,
      },
      {
        daysAgo: 90, type: "email", direction: "outbound", subject: "Re: Looking for a sporty AWD sedan",
        content:
          "Hi James, thanks for reaching out. We don't have an AWD performance sedan on the lot right now, but they come through fairly often. I'll watch our incoming inventory and reach out as soon as one lands. Happy to appraise your S4 any time.\n\nMaya Chen\nCascade Auto Group",
      },
      {
        daysAgo: 85, type: "call", direction: "inbound",
        content:
          "Call summary: James called back. He says he's not in a rush and is happy to wait three to six months for the right car. He'd take an AMG C-Class over anything else if one shows up. He was clear that he's not interested in an SUV, even a fast one. Still plans to trade in the S4.",
        preferences: [
          { category: "model", value: "C-Class", quote: "He'd take an AMG C-Class over anything else" },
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
    scenario: "S2 contradiction: wanted an SUV, later said convertibles only",
    conversations: [
      {
        daysAgo: 125, type: "email", direction: "inbound", subject: "Luxury SUV options",
        content:
          "Hello, I'm looking for a luxury SUV, mostly for weekend trips to the lake. I've been reading about the Land Rover Range Rover. I'd like to keep it under $55,000. What do you have?\n\nPriya",
        preferences: [
          { category: "body_type", value: "suv", quote: "a luxury SUV" },
          { category: "make", value: "Land Rover", quote: "the Land Rover Range Rover" },
          { category: "budget_max", value: 55000, quote: "I'd like to keep it under $55,000" },
          { category: "use_case", value: "weekend trips", quote: "weekend trips to the lake" },
        ],
        intent: "medium",
      },
      {
        daysAgo: 122, type: "email", direction: "outbound", subject: "Re: Luxury SUV options",
        content: "Hi Priya, we have a couple of SUVs arriving next month. I'll send details when they're in.\n\nDaniel Okafor",
      },
      {
        daysAgo: 21, type: "sms", direction: "inbound",
        content:
          "Hi Daniel, change of plans. We kept the family car, so it's actually only convertibles now for me. Something fun for summer, a Porsche Boxster would be ideal. No SUVs. Budget is now up to $60,000.",
        preferences: [
          { category: "body_type", value: "convertible", quote: "it's actually only convertibles now for me" },
          { category: "body_type", value: "suv", polarity: "exclude", quote: "No SUVs" },
          { category: "make", value: "Porsche", quote: "a Porsche Boxster would be ideal" },
          { category: "model", value: "Boxster", quote: "a Porsche Boxster would be ideal" },
          { category: "budget_max", value: 60000, quote: "Budget is now up to $60,000" },
        ],
        intent: "medium",
      },
      { daysAgo: 20, type: "sms", direction: "outbound", content: "Got it Priya, convertibles only. I'll keep an eye out for a clean Boxster for you." },
    ],
  },
  {
    key: "tunde", firstName: "Tunde", lastName: "Adeyemi", assignedTo: "sofia", status: "active", leadStatus: "interested",
    scenario: "S3 explicit exclusion: no SUVs, needs a truck",
    conversations: [
      {
        daysAgo: 30, type: "email", direction: "inbound", subject: "Truck for the horse trailer",
        content:
          "Hi there, we haul a horse trailer most weekends, so I need a proper truck. Absolutely no SUVs. I've had two and neither could tow what we need. Our budget is about $160,000. We'd prefer a Ford or a Ram. We'd like to have something before the show season starts next month.\n\nTunde Adeyemi",
        preferences: [
          { category: "body_type", value: "truck", quote: "I need a proper truck" },
          { category: "body_type", value: "suv", polarity: "exclude", quote: "Absolutely no SUVs" },
          { category: "budget_max", value: 160000, quote: "Our budget is about $160,000" },
          { category: "make", value: "Ford", quote: "We'd prefer a Ford or a Ram" },
          { category: "make", value: "Ram", quote: "We'd prefer a Ford or a Ram" },
          { category: "use_case", value: "towing", quote: "we haul a horse trailer most weekends" },
        ],
        intent: "high", timeline: "within 1 month",
      },
      {
        daysAgo: 29, type: "email", direction: "outbound", subject: "Re: Truck for the horse trailer",
        content: "Hi Tunde, understood, trucks only. I'll check what we have and what's arriving and get back to you this week.\n\nSofia Ramirez",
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
          "Hi, I've wanted a Porsche 911 for years and I'm finally in a position to buy one. I'm after a 911 coupe, 2020 or newer. I can spend up to $320,000. Clean history matters more to me than colour.\n\nMarcus Lindqvist",
        preferences: [
          { category: "make", value: "Porsche", quote: "a Porsche 911" },
          { category: "model", value: "911", quote: "a 911 coupe" },
          { category: "body_type", value: "coupe", quote: "a 911 coupe" },
          { category: "year_min", value: 2020, quote: "2020 or newer" },
          { category: "budget_max", value: 320000, quote: "I can spend up to $320,000" },
        ],
        intent: "high",
      },
      {
        daysAgo: 148, type: "email", direction: "outbound", subject: "Re: Porsche 911",
        content: "Hi Marcus, great choice. We see a few 911s a year. I'll call you the moment a clean one arrives.\n\nMaya Chen",
      },
      {
        daysAgo: 140, type: "call", direction: "inbound",
        content:
          "Call summary: Marcus called to say he's postponing the purchase until his Q1 bonus comes through. He still wants a 911 and asked us to call him when a clean one shows up.",
        intent: "medium", timeline: "postponed until Q1 bonus",
      },
    ],
  },
  {
    key: "greg", firstName: "Greg", lastName: "Novak", assignedTo: "daniel", status: "active", leadStatus: "interested",
    scenario: "S5 flexible budget: Ram TRX slightly over his target",
    conversations: [
      {
        daysAgo: 40, type: "email", direction: "inbound", subject: "Ram TRX",
        content:
          "Hi, I'm looking for a Ram 1500 TRX with 4x4 for towing my boat. I'd like to stay around $103,000 but I could stretch a bit for the right truck.\n\nGreg",
        preferences: [
          { category: "make", value: "Ram", quote: "a Ram 1500 TRX" },
          { category: "model", value: "1500", quote: "a Ram 1500 TRX" },
          { category: "body_type", value: "truck", quote: "the right truck" },
          { category: "drivetrain", value: "4x4", quote: "with 4x4" },
          { category: "budget_max", value: 103000, quote: "I'd like to stay around $103,000" },
          { category: "budget_flexibility", value: "flexible", quote: "I could stretch a bit for the right truck" },
          { category: "use_case", value: "towing", quote: "for towing my boat" },
        ],
        intent: "medium",
      },
      { daysAgo: 39, type: "email", direction: "outbound", subject: "Re: Ram TRX", content: "Hi Greg, no TRX today but they move quickly. I'll let you know when the next one arrives.\n\nDaniel Okafor" },
    ],
  },
  {
    key: "helen", firstName: "Helen", lastName: "Brandt", assignedTo: "sofia", status: "active", leadStatus: "interested",
    scenario: "S5 strict budget: same Ram TRX is over her hard limit",
    conversations: [
      {
        daysAgo: 38, type: "email", direction: "inbound", subject: "Ram 1500",
        content:
          "Hello, I want a Ram 1500 with 4x4 for the ranch road. $100,000 is my hard limit, not a dollar more, taxes aside. Please only contact me about trucks at or under that.\n\nHelen Brandt",
        preferences: [
          { category: "model", value: "1500", quote: "I want a Ram 1500" },
          { category: "body_type", value: "truck", quote: "only contact me about trucks" },
          { category: "drivetrain", value: "4x4", quote: "with 4x4" },
          { category: "budget_max", value: 100000, quote: "$100,000 is my hard limit" },
          { category: "budget_flexibility", value: "strict", quote: "my hard limit, not a dollar more" },
        ],
        intent: "medium",
      },
      { daysAgo: 37, type: "email", direction: "outbound", subject: "Re: Ram 1500", content: "Hi Helen, noted on the $100,000 limit. I'll only reach out with trucks that fit.\n\nSofia Ramirez" },
    ],
  },
  {
    key: "aisha", firstName: "Aisha", lastName: "Rahman", assignedTo: "maya", status: "dormant", leadStatus: "dormant", consent: true,
    scenario: "S6 EV buyer: matches the GMC Hummer EV",
    conversations: [
      {
        daysAgo: 70, type: "email", direction: "inbound", subject: "Electric SUV",
        content:
          "Hi, we're ready to go electric. I'm interested in an electric SUV like the GMC Hummer EV or the Rivian R1S. We already have a home charger installed. Our budget is up to $95,000. You're welcome to email me directly when something comes in.\n\nAisha Rahman",
        preferences: [
          { category: "fuel_type", value: "electric", quote: "an electric SUV" },
          { category: "body_type", value: "suv", quote: "an electric SUV" },
          { category: "make", value: "GMC", quote: "the GMC Hummer EV" },
          { category: "model", value: "Hummer EV", quote: "the GMC Hummer EV" },
          { category: "make", value: "Rivian", quote: "the Rivian R1S" },
          { category: "budget_max", value: 95000, quote: "Our budget is up to $95,000" },
        ],
        intent: "high",
      },
      { daysAgo: 69, type: "email", direction: "outbound", subject: "Re: Electric SUV", content: "Hi Aisha, thanks for the note. I'll put together some options and email you.\n\nMaya Chen" },
      { daysAgo: 68, type: "note", direction: "internal", content: "Aisha Rahman: meant to send EV options, got pulled onto month-end deliveries. Needs follow-up." },
    ],
  },
  {
    key: "laura", firstName: "Laura", lastName: "Kim", assignedTo: "daniel", status: "purchased", leadStatus: "converted", purchasedDaysAgo: 28,
    scenario: "S9 negative control: already purchased, must never be matched",
    conversations: [
      {
        daysAgo: 50, type: "email", direction: "inbound", subject: "AWD SUV under 60k",
        content: "Hi, I'm looking for an AWD SUV for under $60,000. A used Range Rover would be perfect.\n\nLaura",
        preferences: [
          { category: "drivetrain", value: "AWD", quote: "an AWD SUV" },
          { category: "body_type", value: "suv", quote: "an AWD SUV" },
          { category: "budget_max", value: 60000, quote: "for under $60,000" },
          { category: "model", value: "Range Rover", quote: "A used Range Rover would be perfect" },
        ],
        intent: "high",
      },
      { daysAgo: 28, type: "note", direction: "internal", content: "Laura Kim purchased a 2019 Land Rover Range Rover HSE. Delivered today. Very happy." },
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
        daysAgo: 100, type: "email", direction: "inbound", subject: "Lotus convertible",
        content: "Hi, do you have any Lotus Elise convertibles with a manual transmission? Budget is around $60,000.\n\nNora",
        preferences: [
          { category: "make", value: "Lotus", quote: "Lotus Elise convertibles" },
          { category: "model", value: "Elise", quote: "Lotus Elise convertibles" },
          { category: "body_type", value: "convertible", quote: "Lotus Elise convertibles" },
          { category: "transmission", value: "manual", quote: "with a manual transmission" },
          { category: "budget_max", value: 60000, quote: "Budget is around $60,000" },
        ],
        intent: "medium",
      },
      { daysAgo: 80, type: "call", direction: "inbound", content: "Call summary: Nora let us know she bought an Elise from a private seller. Closing the lead." },
    ],
  },
];
