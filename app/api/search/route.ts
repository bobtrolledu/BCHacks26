import { NextResponse } from "next/server";
import { z } from "zod";
import { parseBody, requireApiUser, serverError } from "@/lib/api/respond";
import { searchCustomers } from "@/lib/search/hybrid";
import { createClient } from "@/lib/supabase/server";

const bodySchema = z.object({ query: z.string().trim().min(3, "Enter a longer question.").max(400) });

/** Natural-language customer search. Returns matching customers with evidence. */
export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;
  const body = await parseBody(request, bodySchema);
  if (!body.ok) return body.response;

  try {
    const supabase = await createClient();
    return NextResponse.json(await searchCustomers(supabase, body.value.query));
  } catch (error) {
    return serverError("search", error);
  }
}
