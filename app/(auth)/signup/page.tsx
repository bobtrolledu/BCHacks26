import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { listDealershipsForSignUp } from "@/lib/portal/data";
import { SignUpForm } from "./signup-form";

export const metadata: Metadata = { title: "Create account" };

async function Form() {
  // The dealership list is read per request, not at build time.
  await connection();
  return <SignUpForm dealerships={await listDealershipsForSignUp()} />;
}

/** Customer sign-up. Staff accounts are created by the dealership, not here. */
export default function SignUpPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-sidebar p-4">
      <div className="absolute right-4 top-3"><ThemeToggle /></div>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="font-heading text-2xl uppercase tracking-[0.3em] text-primary">Deadstock</CardTitle>
          <CardDescription>Create a customer account to see vehicles that fit what you want.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-72 w-full" />}>
            <Form />
          </Suspense>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Already have an account? <Link href="/login" className="font-medium text-primary hover:underline">Sign in</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
