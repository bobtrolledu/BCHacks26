import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <div className="relative flex min-h-screen items-center justify-center bg-sidebar p-4">
      <div className="absolute right-4 top-3"><ThemeToggle /></div>
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="font-heading text-2xl uppercase tracking-[0.3em] text-primary">Deadstock</CardTitle>
          <CardDescription>Sign in to your dealership workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm />
          <p className="mt-4 border-t pt-4 text-center text-sm text-muted-foreground">
            Shopping for a vehicle?{" "}
            <Link href="/shop" className="font-medium text-primary underline-offset-4 hover:underline">
              Explore public listings
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
