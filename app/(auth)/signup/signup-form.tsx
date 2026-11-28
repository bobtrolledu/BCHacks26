"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signUpCustomer, type SignInState } from "@/lib/auth/actions";

const initialState: SignInState = { error: null };

/** Customer sign-up. With one dealership the choice is made for them; with several they pick from a list. */
export function SignUpForm({ dealerships }: { dealerships: { id: string; name: string }[] }) {
  const [state, formAction, pending] = useActionState(signUpCustomer, initialState);

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="firstName">First name</Label>
          <Input id="firstName" name="firstName" autoComplete="given-name" required />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="lastName">Last name</Label>
          <Input id="lastName" name="lastName" autoComplete="family-name" required />
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
        <p className="text-xs text-muted-foreground">At least 8 characters.</p>
      </div>
      {dealerships.length === 1 ? (
        <input type="hidden" name="dealershipId" value={dealerships[0].id} />
      ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="dealershipId">Your dealership</Label>
          <select
            id="dealershipId" name="dealershipId" required defaultValue=""
            className="h-9 rounded-md border border-input bg-transparent px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring"
          >
            <option value="" disabled>Choose a dealership</option>
            {dealerships.map((dealership) => <option key={dealership.id} value={dealership.id}>{dealership.name}</option>)}
          </select>
        </div>
      )}
      {state.error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-300">
          {state.error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Creating your account…" : "Create account"}
      </Button>
    </form>
  );
}
