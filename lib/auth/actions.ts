"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { CUSTOMER_ACCOUNT_TYPE } from "@/lib/auth/account-type";
import { notifyNewCustomer } from "@/lib/portal/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const credentialsSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

const NO_ACCESS = "This account no longer has access. Ask your dealership manager.";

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
  const { data, error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { error: error.code === "user_banned" ? NO_ACCESS : "Incorrect email or password." };

  // Staff must be managers. RLS returns no users row for anyone else.
  if (data.user.app_metadata?.account_type !== CUSTOMER_ACCOUNT_TYPE) {
    const { data: manager } = await supabase.from("users").select("id").eq("id", data.user.id).maybeSingle();
    if (!manager) {
      await supabase.auth.signOut();
      return { error: NO_ACCESS };
    }
  }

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

  // A dealership with a single manager gives the new lead straight to them; otherwise a manager picks it up.
  const managers = await admin.from("users").select("id").eq("dealership_id", dealershipId).eq("role", "manager");
  const owner = managers.data?.length === 1 ? managers.data[0].id : null;
  const inserted = await admin.from("customers").insert({
    dealership_id: dealershipId, auth_user_id: created.data.user.id, first_name: firstName, last_name: lastName, email, assigned_user_id: owner,
  }).select("id").single();
  if (inserted.error) {
    // Do not leave a login behind that has no customer record.
    await admin.auth.admin.deleteUser(created.data.user.id);
    return { error: "Could not create your account. Please try again." };
  }

  // The account exists either way; a failed notification is logged rather than shown to the buyer.
  try {
    await notifyNewCustomer({ id: inserted.data.id, dealershipId, name: `${firstName} ${lastName}`, assignedUserId: owner });
  } catch (notifyError) {
    console.error("[signup.notify]", notifyError instanceof Error ? notifyError.message : notifyError);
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
