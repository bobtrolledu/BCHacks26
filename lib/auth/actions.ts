"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { CUSTOMER_ACCOUNT_TYPE } from "@/lib/auth/account-type";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const credentialsSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export interface SignInState {
  error: string | null;
}

/** Signs in with email and password, then sends the user to their workspace. */
export async function signIn(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: "Incorrect email or password." };

  redirect("/");
}

const signUpSchema = z.object({
  firstName: z.string().trim().min(1, "Enter your first name.").max(60),
  lastName: z.string().trim().min(1, "Enter your last name.").max(60),
  email: z.email("Enter a valid email address.").max(200),
  password: z.string().min(8, "Choose a password of at least 8 characters.").max(200),
  dealershipId: z.uuid("Choose your dealership."),
});

/**
 * Creates a customer portal account: an auth user marked as a customer and a
 * new customer record at the chosen dealership, which staff see as a new lead.
 * An email already on file with the dealership is refused rather than linked,
 * because linking would hand that customer's history to whoever typed the
 * address. The email is not verified; see "Known limitations" in the README.
 */
export async function signUpCustomer(_previous: SignInState, formData: FormData): Promise<SignInState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { firstName, lastName, password, dealershipId } = parsed.data;
  const email = parsed.data.email.toLowerCase();
  const admin = createAdminClient();

  const [dealership, onFile] = await Promise.all([
    admin.from("dealerships").select("id").eq("id", dealershipId).maybeSingle(),
    admin.from("customers").select("id").eq("dealership_id", dealershipId).ilike("email", email).limit(1),
  ]);
  if (dealership.error || onFile.error) return { error: "Something went wrong. Please try again." };
  if (!dealership.data) return { error: "Choose your dealership." };
  if (onFile.data.length > 0) {
    return { error: "This email is already on file with the dealership. Sign in, or ask the dealership to set up your account." };
  }

  const created = await admin.auth.admin.createUser({
    email, password, email_confirm: true, app_metadata: { account_type: CUSTOMER_ACCOUNT_TYPE },
  });
  if (created.error) {
    return { error: created.error.code === "email_exists" ? "An account with this email already exists. Sign in instead." : "Could not create your account. Please try again." };
  }

  const inserted = await admin.from("customers").insert({
    dealership_id: dealershipId, auth_user_id: created.data.user.id, first_name: firstName, last_name: lastName, email,
  });
  if (inserted.error) {
    // Do not leave a login behind that has no customer record.
    await admin.auth.admin.deleteUser(created.data.user.id);
    return { error: "Could not create your account. Please try again." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Your account was created. Please sign in." };
  redirect("/portal/preferences");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
