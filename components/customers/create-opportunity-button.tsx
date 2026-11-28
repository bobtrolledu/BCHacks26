"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/api/client";

/** Saves a match as an opportunity assigned to the customer's salesperson. */
export function CreateOpportunityButton({ customerId, vehicleId, onCreated }: {
  customerId: string; vehicleId: string; onCreated?: () => void;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function create() {
    startTransition(async () => {
      const result = await apiRequest("/api/opportunities", "POST", { customerId, vehicleId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Opportunity created and assigned to the customer's salesperson.");
      onCreated?.();
      router.refresh();
    });
  }

  return (
    <Button size="sm" disabled={pending} onClick={create}>
      <Plus className="size-4" aria-hidden />
      {pending ? "Creating…" : "Create opportunity"}
    </Button>
  );
}
