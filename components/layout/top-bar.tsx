import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentUser } from "@/lib/auth/session";
import { formatRelative } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { MobileNav } from "./mobile-nav";
import { NotificationBell } from "./notification-bell";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

async function TopBarContent() {
  const user = await getCurrentUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data: notifications } = await supabase
    .from("notifications")
    .select("id, title, body, link, read_at, created_at")
    .order("created_at", { ascending: false })
    .limit(15);

  return (
    <>
      <MobileNav isManager={user.role === "manager"} />
      <span className="font-heading text-lg font-semibold uppercase tracking-[0.3em] md:hidden">Deadstock</span>
      <div className="ml-auto flex items-center gap-1">
        <ThemeToggle />
        <NotificationBell
          items={(notifications ?? []).map((notification) => ({
            id: notification.id,
            title: notification.title,
            body: notification.body,
            link: notification.link,
            createdLabel: formatRelative(notification.created_at),
            unread: notification.read_at === null,
          }))}
        />
        <UserMenu
          fullName={user.fullName}
          email={user.email}
          roleLabel={user.role === "manager" ? "Manager" : "Salesperson"}
          isManager={user.role === "manager"}
        />
      </div>
    </>
  );
}

export function TopBar() {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-background px-4 md:px-8">
      <Suspense fallback={<Skeleton className="ml-auto h-8 w-40" />}>
        <TopBarContent />
      </Suspense>
    </header>
  );
}
