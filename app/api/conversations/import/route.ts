import { NextResponse } from "next/server";
import { after } from "next/server";
import { z } from "zod";
import { analyzeConversation } from "@/lib/ai/ingest";
import { parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { createClient } from "@/lib/supabase/server";
import { parseCsv, type CsvRowError } from "@/lib/validation/csv";

const MAX_ROWS = 200;
const bodySchema = z.object({ csv: z.string().min(1, "The file is empty.").max(2_000_000) });

const rowSchema = z.object({
  customer_email: z.email("customer_email must be a valid email"),
  type: z.enum(["email", "sms", "call", "note"]),
  direction: z.enum(["inbound", "outbound", "internal"]),
  occurred_at: z.string().refine((value) => !Number.isNaN(Date.parse(value)), "occurred_at must be a date").transform((value) => new Date(value).toISOString()),
  subject: z.string().trim().max(200).optional(),
  content: z.string().trim().min(1, "content is required").max(20_000),
});

/**
 * Imports conversations from CSV (columns: customer_email, type, direction,
 * occurred_at, subject, content). Customers are matched by email. Valid rows
 * are imported even when others fail; AI analysis continues after the response.
 */
export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  const { rows, errors } = parseCsv(body.value.csv, rowSchema, MAX_ROWS);
  const supabase = await createClient();

  const emails = [...new Set(rows.map((row) => row.value.customer_email.toLowerCase()))];
  const customers = emails.length
    ? await supabase.from("customers").select("id, email, last_contacted_at").in("email", emails)
    : { data: [], error: null };
  if (customers.error) return serverError("conversations.import.customers", customers.error);
  const customerByEmail = new Map(customers.data.map((customer) => [customer.email?.toLowerCase(), customer]));

  const rowErrors: CsvRowError[] = [...errors];
  const inserts = rows.flatMap(({ row, value }) => {
    const customer = customerByEmail.get(value.customer_email.toLowerCase());
    if (!customer) {
      rowErrors.push({ row, message: `No customer with email ${value.customer_email}` });
      return [];
    }
    return [{
      dealership_id: auth.value.dealershipId, customer_id: customer.id, user_id: value.direction === "inbound" ? null : auth.value.id,
      type: value.type, direction: value.type === "note" ? "internal" as const : value.direction,
      subject: value.subject || null, content: value.content, occurred_at: value.occurred_at, source: "csv" as const,
    }];
  });

  if (inserts.length === 0) {
    return NextResponse.json({ imported: 0, errors: rowErrors.sort((a, b) => a.row - b.row) }, { status: rowErrors.length ? 400 : 200 });
  }

  const inserted = await supabase.from("conversations").insert(inserts).select("id, customer_id, direction, occurred_at");
  if (inserted.error) return serverError("conversations.import.insert", inserted.error);

  // Keep each customer's "last contacted" date in step with the imported history.
  const latestContact = new Map<string, string>();
  for (const conversation of inserted.data) {
    if (conversation.direction === "internal") continue;
    const current = latestContact.get(conversation.customer_id);
    if (!current || conversation.occurred_at > current) latestContact.set(conversation.customer_id, conversation.occurred_at);
  }
  for (const customer of customers.data) {
    const latest = latestContact.get(customer.id);
    if (latest && (!customer.last_contacted_at || latest > customer.last_contacted_at)) {
      const { error } = await supabase.from("customers").update({ last_contacted_at: latest }).eq("id", customer.id);
      if (error) return serverError("conversations.import.lastContact", error);
    }
  }

  // Analysis can take a few seconds per conversation, so it runs after the response is sent.
  after(async () => {
    for (const conversation of inserted.data) {
      try {
        await analyzeConversation(supabase, conversation.id);
      } catch (error) {
        console.error("[conversations.import.analyze]", error instanceof Error ? error.message : error);
      }
    }
  });

  return NextResponse.json({ imported: inserted.data.length, errors: rowErrors.sort((a, b) => a.row - b.row) }, { status: 201 });
}
