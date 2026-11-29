"use client";

import { useState } from "react";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { NavLinks } from "./nav-links";

/** Slide-out navigation for small screens, where the sidebar is hidden. */
export function MobileNav({ isManager }: { isManager: boolean }) {
  const [open, setOpen] = useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation">
          <Menu className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="w-64 bg-sidebar p-4 text-sidebar-foreground">
        <SheetTitle className="px-3 pb-4 font-heading text-xl font-semibold uppercase tracking-[0.3em]">Deadstock</SheetTitle>
        <NavLinks isManager={isManager} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
