import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { Suspense } from "react";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-sidebar p-4">
      <div className="absolute right-4 top-3"><ThemeToggle /></div>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="font-heading text-2xl uppercase tracking-[0.3em] text-primary">Deadstock</CardTitle>
          <CardDescription>Sign in as a dealership manager or as a customer.</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={null}>
            <LoginForm />
          </Suspense>
          <p className="mt-4 text-center text-sm text-muted-foreground">
            Shopping for a vehicle? <Link href="/shop" className="font-medium text-primary hover:underline">See what fits you</Link>
            {" or "}
            <Link href="/signup" className="font-medium text-primary hover:underline">create an account</Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
