import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Enums } from "@/types/database";

export interface CurrentUser {
  id: string;
  dealershipId: string;
  dealershipName: string;
  fullName: string;
  email: string;
  role: Enums<"user_role">;
}

/**
 * The signed-in user with their dealership and role, or null. Cached per
 * request. Reads cookies, so callers must render inside a <Suspense> boundary.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (!userId) return null;

  const { data } = await supabase
    .from("users")
    .select("id, dealership_id, full_name, email, role, dealerships(name)")
    .eq("id", userId)
    .maybeSingle();
  if (!data) return null;

  return {
    id: data.id,
    dealershipId: data.dealership_id,
    dealershipName: data.dealerships?.name ?? "",
    fullName: data.full_name,
    email: data.email,
    role: data.role,
  };
});

/** Returns the signed-in user or redirects to the login page. */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Returns the signed-in manager, or redirects salespeople to their workspace. */
export async function requireManager(): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== "manager") redirect("/customers");
  return user;
}
