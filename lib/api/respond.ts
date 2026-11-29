import "server-only";
import { NextResponse } from "next/server";
import type { z } from "zod";
import { getCurrentUser, getPortalCustomer, type CurrentUser, type PortalCustomer } from "@/lib/auth/session";

export interface ApiError {
  error: string;
  details?: string[];
}

/** JSON error response with a safe, user-facing message. Never include stack traces. */
export function jsonError(status: number, error: string, details?: string[]): NextResponse<ApiError> {
  return NextResponse.json({ error, ...(details ? { details } : {}) }, { status });
}

type Result<T> = { ok: true; value: T } | { ok: false; response: NextResponse<ApiError> };

/** Resolves the signed-in user for a route handler, or a 401/403 response. */
export async function requireApiUser(options: { managerOnly?: boolean } = {}): Promise<Result<CurrentUser>> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, response: jsonError(401, "You need to sign in.") };
  if (options.managerOnly && user.role !== "manager") {
    return { ok: false, response: jsonError(403, "Only managers can do this.") };
  }
  return { ok: true, value: user };
}

/** Resolves the signed-in portal customer for a route handler, or a 401 response. */
export async function requireApiCustomer(): Promise<Result<PortalCustomer>> {
  const customer = await getPortalCustomer();
  if (!customer) return { ok: false, response: jsonError(401, "You need to sign in.") };
  return { ok: true, value: customer };
}

/** Parses and validates a JSON request body, or returns a 400 response listing what is wrong. */
export async function parseBody<T extends z.ZodType>(request: Request, schema: T): Promise<Result<z.infer<T>>> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false, response: jsonError(400, "Request body must be valid JSON.") };
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`);
    return { ok: false, response: jsonError(400, "Some fields are invalid.", details) };
  }
  return { ok: true, value: parsed.data };
}

/** Logs the real error on the server and returns a generic 500 to the client. */
export function serverError(context: string, error: unknown): NextResponse<ApiError> {
  console.error(`[${context}]`, error instanceof Error ? error.message : error);
  return jsonError(500, "Something went wrong. Please try again.");
}
