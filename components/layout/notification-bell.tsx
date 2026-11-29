"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Bell } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export interface NotificationItem {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  createdLabel: string;
  unread: boolean;
}

/** Bell icon with the signed-in user's latest notifications. */
export function NotificationBell({ items }: { items: NotificationItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const unreadCount = items.filter((item) => item.unread).length;

  function markAllRead() {
    startTransition(async () => {
      const response = await fetch("/api/notifications", { method: "PATCH" });
      if (!response.ok) {
        toast.error("Could not mark notifications as read.");
        return;
      }
      router.refresh();
    });
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Notifications, ${unreadCount} unread`}>
          <Bell className="size-5" />
          {unreadCount > 0 && (
            <span className="absolute right-1 top-1 flex size-4 items-center justify-center rounded-full bg-red-600 text-[10px] font-semibold text-white">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="flex items-center justify-between border-b px-4 py-3">
          <p className="text-sm font-semibold">Notifications</p>
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" className="h-7 text-xs" disabled={pending} onClick={markAllRead}>
              Mark all read
            </Button>
          )}
        </div>
        {items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">No notifications yet.</p>
        ) : (
          <ul className="max-h-80 divide-y overflow-y-auto">
            {items.map((item) => {
              const content = (
                <>
                  <p className="flex items-center gap-2 text-sm font-medium">
                    {item.unread && <span className="size-1.5 shrink-0 rounded-full bg-red-600" aria-label="Unread" />}
                    {item.title}
                  </p>
                  {item.body && <p className="mt-0.5 text-xs text-muted-foreground">{item.body}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">{item.createdLabel}</p>
                </>
              );
              return (
                <li key={item.id}>
                  {item.link ? (
                    <Link href={item.link} onClick={() => setOpen(false)} className="block px-4 py-3 hover:bg-muted">
                      {content}
                    </Link>
                  ) : (
                    <div className="px-4 py-3">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
