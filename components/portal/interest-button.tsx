"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api/client";

/** Lets a customer ask the dealership to contact them about one vehicle. Shows a confirmation once asked. */
export function InterestButton({ vehicleId, requested }: { vehicleId: string; requested: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  if (requested) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-300">
        <Check className="size-4" aria-hidden /> We&apos;ll be in touch
      </p>
    );
  }

  function request() {
    startTransition(async () => {
      const result = await apiRequest("/api/portal/interest", "POST", { vehicleId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Thanks. Someone from the dealership will contact you about this vehicle.");
      router.refresh();
    });
  }

  return (
    <Button size="sm" disabled={pending} onClick={request}>
      {pending ? "Sending…" : "I'm interested"}
    </Button>
  );
}
