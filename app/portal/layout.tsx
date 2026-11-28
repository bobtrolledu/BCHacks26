import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { PortalNav } from "@/components/portal/portal-nav";
import { Button } from "@/components/ui/button";
import { signOut } from "@/lib/auth/actions";
import { getPortalCustomer } from "@/lib/auth/session";

async function DealershipName() {
  const customer = await getPortalCustomer();
  return customer ? <span className="hidden text-sm text-muted-foreground sm:inline">{customer.dealershipName}</span> : null;
}

/** The customer portal: a single top bar with three links, kept separate from the staff app. */
export default function PortalLayout({ children }: LayoutProps<"/portal">) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b bg-sidebar">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-4 py-2">
          <span className="font-heading text-lg font-semibold uppercase tracking-[0.3em]">Deadstock</span>
          <Suspense fallback={null}>
            <DealershipName />
          </Suspense>
          <div className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <form action={signOut}>
              <Button type="submit" variant="ghost" size="sm">
                <LogOut className="size-4" aria-hidden /> Sign out
              </Button>
            </form>
          </div>
          <div className="w-full">
            <PortalNav />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 p-4 md:py-8">{children}</main>
    </div>
  );
}
