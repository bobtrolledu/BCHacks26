"use client";

import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import { THEME_STORAGE_KEY } from "@/lib/theme";

function toggleTheme() {
  const dark = document.documentElement.classList.toggle("dark");
  try {
    localStorage.setItem(THEME_STORAGE_KEY, dark ? "dark" : "light");
  } catch {
    // Storage can be blocked (private windows); the theme still switches for this page.
  }
}

/** Switches between the light and dark themes and remembers the choice in this browser. CSS picks the icon, so server and browser markup match. */
export function ThemeToggle() {
  return (
    <Button variant="ghost" size="icon" aria-label="Switch between light and dark mode" onClick={toggleTheme}>
      <Sun className="hidden size-5 dark:block" aria-hidden />
      <Moon className="size-5 dark:hidden" aria-hidden />
    </Button>
  );
}
