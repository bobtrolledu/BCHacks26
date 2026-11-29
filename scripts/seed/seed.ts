/**
 * Seeds the demo dataset. Safe to run repeatedly: it deletes the demo
 * dealerships (cascading to all their rows) and the demo auth users first.
 *
 * Run with: npm run seed
 */
import { randomUUID } from "node:crypto";
import { loadEnvConfig } from "@next/env";
import { normalizePreferenceValue } from "@/lib/matching/normalize";
import { strengthForQuote } from "@/lib/matching/read-text";
import { rebuildCustomerProfile } from "@/lib/profile/rebuild";
import type { TablesInsert } from "@/types/database";
import { backgroundCustomers } from "./data/background";
import { designedCustomers } from "./data/customers";
import { seedOpportunities } from "./data/opportunities";
import type { SeedCustomer, UserKey } from "./data/types";
import { CUSTOMER_ACCOUNT_TYPE } from "@/lib/auth/account-type";
import { DEMO_DEALERSHIP, DEMO_PORTAL_CUSTOMER, OTHER_DEALERSHIP, demoUsers, otherDealershipUsers } from "./data/users";
import { vehicles } from "./data/vehicles";

loadEnvConfig(process.cwd());

const DAY_MS = 24 * 60 * 60 * 1000;
const now = Date.now();
/** Dates are relative to today so "three months ago" stays true whenever the seed runs. */
const daysAgo = (days: number, hour = 10) => {
  const date = new Date(now - days * DAY_MS);
  date.setUTCHours(hour + 8, (days * 7) % 60, 0, 0);
  return date.toISOString();
};

function check<T>(step: string, result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(`${step}: ${result.error.message}`);
  return result.data;
}

async function main() {
  const { createAdminClient } = await import("@/lib/supabase/admin");
  const { computeMatches, saveOpportunity } = await import("@/lib/matching/run");
  const db = createAdminClient();
  const password = process.env.DEMO_USER_PASSWORD;
  if (!password || password.length < 8) throw new Error("DEMO_USER_PASSWORD must be set (8+ characters).");

  // 1. Reset. Portal logins are auth users linked from customer rows, so collect them before the rows are deleted.
  const portalLogins = check("list portal logins", await db.from("customers").select("auth_user_id")
    .in("dealership_id", [DEMO_DEALERSHIP.id, OTHER_DEALERSHIP.id]).not("auth_user_id", "is", null));
  for (const login of portalLogins ?? []) {
    const { error } = await db.auth.admin.deleteUser(login.auth_user_id!);
    if (error && error.status !== 404) throw new Error(`delete portal login: ${error.message}`);
  }
  check("delete dealerships", await db.from("dealerships").delete().in("id", [DEMO_DEALERSHIP.id, OTHER_DEALERSHIP.id]));
  const demoEmails = new Set([...demoUsers.map((user) => user.email), ...otherDealershipUsers.map((user) => user.email), DEMO_PORTAL_CUSTOMER.email]);
  const existing = await db.auth.admin.listUsers({ perPage: 1000 });
  if (existing.error) throw new Error(`list auth users: ${existing.error.message}`);
  for (const user of existing.data.users) {
    if (user.email && demoEmails.has(user.email)) {
      const { error } = await db.auth.admin.deleteUser(user.id);
      if (error) throw new Error(`delete auth user: ${error.message}`);
    }
  }

  // 2. Dealerships and users.
  check("insert dealerships", await db.from("dealerships").insert([DEMO_DEALERSHIP, OTHER_DEALERSHIP]));

  async function createUser(dealershipId: string, user: { fullName: string; email: string; role: "manager" | "salesperson" }) {
    const created = await db.auth.admin.createUser({ email: user.email, password, email_confirm: true });
    if (created.error) throw new Error(`create auth user: ${created.error.message}`);
    check("insert user", await db.from("users").insert({
      id: created.data.user.id, dealership_id: dealershipId, full_name: user.fullName, email: user.email, role: user.role,
    }));
    return created.data.user.id;
  }

  const userIds = {} as Record<UserKey, string>;
  for (const user of demoUsers) userIds[user.key] = await createUser(DEMO_DEALERSHIP.id, user);
  const otherUserIds: Record<string, string> = {};
  for (const user of otherDealershipUsers) otherUserIds[user.key] = await createUser(OTHER_DEALERSHIP.id, user);

  // 3. Vehicles.
  const vehicleIds = new Map<string, string>();
  const vehicleRows: TablesInsert<"vehicles">[] = vehicles.map((vehicle) => {
    const id = randomUUID();
    vehicleIds.set(vehicle.key, id);
    return {
      id, dealership_id: DEMO_DEALERSHIP.id,
      stock_number: vehicle.stockNumber, vin: vehicle.vin,
      year: vehicle.year, make: vehicle.make, model: vehicle.model, trim: vehicle.trim,
      body_type: vehicle.bodyType, drivetrain: vehicle.drivetrain, fuel_type: vehicle.fuelType,
      transmission: vehicle.transmission, engine: vehicle.engine, mileage: vehicle.mileage, price: vehicle.price,
      exterior_color: vehicle.color, image_url: vehicle.imageUrl, features: vehicle.features, description: vehicle.description,
      status: vehicle.status ?? "available", acquired_at: daysAgo(vehicle.daysInInventory, 9),
    };
  });
  check("insert vehicles", await db.from("vehicles").insert(vehicleRows));

  // 4. Customers, conversations, extractions and preferences.
  const allCustomers: SeedCustomer[] = [...designedCustomers, ...backgroundCustomers];
  const customerIds = new Map<string, string>();
  const customerRows: TablesInsert<"customers">[] = [];
  const conversationRows: TablesInsert<"conversations">[] = [];
  const extractionRows: TablesInsert<"conversation_extractions">[] = [];
  const preferenceRows: TablesInsert<"customer_preferences">[] = [];

  allCustomers.forEach((customer, index) => {
    const budgetFlexibility = customer.conversations.flatMap((conversation) => conversation.preferences ?? [])
      .filter((preference) => preference.category === "budget_flexibility")
      .map((preference) => normalizePreferenceValue("budget_flexibility", String(preference.value)) as "strict" | "flexible").at(-1) ?? null;
    const customerId = randomUUID();
    customerIds.set(customer.key, customerId);
    const contactDays = customer.conversations.filter((c) => c.direction !== "internal").map((c) => c.daysAgo);
    const firstDay = Math.max(...customer.conversations.map((c) => c.daysAgo));
    const emailName = `${customer.firstName}.${customer.lastName}`.toLowerCase().replace(/[^a-z.]/g, "");

    customerRows.push({
      id: customerId, dealership_id: DEMO_DEALERSHIP.id, assigned_user_id: userIds[customer.assignedTo],
      first_name: customer.firstName, last_name: customer.lastName,
      email: `${emailName}@example.com`, phone: `604-555-${String(100 + index).padStart(4, "0")}`,
      status: customer.status, lead_status: customer.leadStatus,
      last_contacted_at: contactDays.length ? daysAgo(Math.min(...contactDays)) : null,
      purchased_at: customer.purchasedDaysAgo !== undefined ? daysAgo(customer.purchasedDaysAgo) : null,
      contact_consent: customer.consent ?? false,
      consent_recorded_at: customer.consent ? daysAgo(firstDay) : null,
      created_at: daysAgo(firstDay),
    });

    customer.conversations.forEach((conversation, order) => {
      const conversationId = randomUUID();
      const occurredAt = daysAgo(conversation.daysAgo, 9 + order);
      conversationRows.push({
        id: conversationId, dealership_id: DEMO_DEALERSHIP.id, customer_id: customerId,
        user_id: conversation.direction === "inbound" ? null : userIds[customer.assignedTo],
        type: conversation.type, direction: conversation.direction, subject: conversation.subject ?? null,
        content: conversation.content, occurred_at: occurredAt, source: "seed",
      });

      const preferences = conversation.preferences ?? [];
      const hasSignal = conversation.intent !== undefined || conversation.timeline !== undefined || conversation.tradeIn !== undefined;
      if (preferences.length === 0 && !hasSignal) return;

      const extractionId = randomUUID();
      extractionRows.push({
        id: extractionId, dealership_id: DEMO_DEALERSHIP.id, conversation_id: conversationId,
        model: "seed", prompt_version: "seed", confidence: 1,
        purchase_intent: conversation.intent ?? null, purchase_timeline: conversation.timeline ?? null,
        trade_in: conversation.tradeIn ?? null,
      });

      for (const preference of preferences) {
        if (!conversation.content.includes(preference.quote)) {
          throw new Error(`Seed quote not found in conversation for ${customer.key}: "${preference.quote}"`);
        }
        const isNumber = typeof preference.value === "number";
        preferenceRows.push({
          dealership_id: DEMO_DEALERSHIP.id, customer_id: customerId, conversation_id: conversationId,
          extraction_id: extractionId, category: preference.category, polarity: preference.polarity ?? "include",
          value_text: isNumber ? null : String(preference.value),
          value_number: isNumber ? Number(preference.value) : null,
          normalized_value: isNumber ? null : normalizePreferenceValue(preference.category, String(preference.value)),
          strength: strengthForQuote(preference.category, preference.quote, budgetFlexibility),
          confidence: 1, evidence_quote: preference.quote, stated_at: occurredAt, source: "seed",
        });
      }
    });
  });

  check("insert customers", await db.from("customers").insert(customerRows));
  check("insert conversations", await db.from("conversations").insert(conversationRows));
  check("insert extractions", await db.from("conversation_extractions").insert(extractionRows));
  check("insert preferences", await db.from("customer_preferences").insert(preferenceRows));

  // 5. Profiles, derived from the preferences just inserted.
  for (const customerId of customerIds.values()) {
    await rebuildCustomerProfile(db, customerId, { source: "seed" });
  }

  // A portal login for one customer, so the customer side can be demonstrated without signing up.
  const portalLogin = await db.auth.admin.createUser({
    email: DEMO_PORTAL_CUSTOMER.email, password, email_confirm: true, app_metadata: { account_type: CUSTOMER_ACCOUNT_TYPE },
  });
  if (portalLogin.error) throw new Error(`create portal login: ${portalLogin.error.message}`);
  check("link portal login", await db.from("customers")
    .update({ auth_user_id: portalLogin.data.user.id }).eq("id", customerIds.get(DEMO_PORTAL_CUSTOMER.customerKey)!));

  // 6. Opportunities, scored by the real matching engine so scores and evidence are never hand-written.
  for (const opportunity of seedOpportunities) {
    const customerId = customerIds.get(opportunity.customer);
    const vehicleId = vehicleIds.get(opportunity.vehicle);
    if (!customerId || !vehicleId) throw new Error(`Unknown opportunity reference: ${opportunity.customer} → ${opportunity.vehicle}`);

    const [match] = await computeMatches(db, { customerId, vehicleId, minScore: 0 });
    if (!match) throw new Error(`Seed opportunity ${opportunity.customer} → ${opportunity.vehicle} is not a valid match.`);
    const saved = await saveOpportunity(db, DEMO_DEALERSHIP.id, match, "seed");
    if (opportunity.status) {
      check("set opportunity status", await db.from("opportunities").update({ status: opportunity.status }).eq("id", saved.id));
    }
  }

  // 7. Automation templates.
  check("insert automations", await db.from("automations").insert([
    {
      dealership_id: DEMO_DEALERSHIP.id, template: "new_inventory_match", name: "New inventory match",
      description: "When a vehicle is added or a customer says what they want, record the matches on New matches and create opportunities for strong ones.",
      config: { minScore: 80, feedMinScore: 65, customerMinScore: 65 },
    },
    {
      dealership_id: DEMO_DEALERSHIP.id, template: "dormant_lead_recovery", name: "Dormant lead recovery",
      description: "Create a follow-up task for customers who have not been contacted recently and have not purchased.", config: { dormantDays: 60 },
    },
    {
      dealership_id: DEMO_DEALERSHIP.id, template: "high_intent_customer", name: "High-intent customer",
      description: "Notify the customer's manager when their purchase intent is high.", config: {},
    },
  ]));

  // 8. A second dealership, to verify tenant isolation.
  const otherCustomerId = randomUUID();
  check("insert other customer", await db.from("customers").insert({
    id: otherCustomerId, dealership_id: OTHER_DEALERSHIP.id, assigned_user_id: otherUserIds.owen,
    first_name: "Isolated", last_name: "Tenant", email: "isolated.tenant@example.com", last_contacted_at: daysAgo(5),
  }));
  check("insert unowned customer", await db.from("customers").insert({
    dealership_id: OTHER_DEALERSHIP.id, assigned_user_id: otherUserIds.sam,
    first_name: "Needs", last_name: "Owner", email: "needs.owner@example.com", last_contacted_at: daysAgo(9),
  }));
  check("insert other conversation", await db.from("conversations").insert({
    dealership_id: OTHER_DEALERSHIP.id, customer_id: otherCustomerId, type: "email", direction: "inbound",
    content: "This conversation belongs to Northside Motors and must never be visible to Cascade Auto Group.",
    occurred_at: daysAgo(5), source: "seed",
  }));
  check("insert other vehicle", await db.from("vehicles").insert({
    dealership_id: OTHER_DEALERSHIP.id, stock_number: "NS1001", year: 2022, make: "Kia", model: "Sorento", trim: "EX",
    body_type: "suv", drivetrain: "AWD", fuel_type: "gas", mileage: 40000, price: 39900,
  }));

  // 9. Retire the former salespeople, exactly as a real dealership is migrated.
  const { retireSalespeople } = await import("@/lib/staff/retire-salespeople");
  const retired = await retireSalespeople(db);

  console.log("Seed complete:", {
    users: demoUsers.length, vehicles: vehicleRows.length, customers: customerRows.length,
    conversations: conversationRows.length, preferences: preferenceRows.length, opportunities: seedOpportunities.length,
    reassigned: retired.map((entry) => `${entry.dealershipName}: ${entry.moved.customers} customers moved, ${entry.flagged} to assign`),
  });
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
