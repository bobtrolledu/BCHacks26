"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api/client";

/** Runs the matching engine across all customers and inventory and saves new strong matches as opportunities. */
export function FindMatchesButton() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run() {
    startTransition(async () => {
      const result = await apiRequest<{ created: number; alreadyExisting: number }>("/api/matching/run", "POST", { save: true });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { created, alreadyExisting } = result.data;
      toast.success(
        created > 0
          ? `Created ${created} new ${created === 1 ? "opportunity" : "opportunities"}.`
          : `No new strong matches. ${alreadyExisting} existing ${alreadyExisting === 1 ? "opportunity is" : "opportunities are"} up to date.`,
      );
      router.refresh();
    });
  }

  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={run}>
      <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden />
      {pending ? "Matching…" : "Find new matches"}
    </Button>
  );
}
