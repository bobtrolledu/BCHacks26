"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api/client";
import { humanize } from "@/lib/format";

/** Inline availability editor for a vehicle. */
export function VehicleStatusSelect({ vehicleId, status }: { vehicleId: string; status: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Select
      value={status}
      disabled={pending}
      onValueChange={(next) =>
        startTransition(async () => {
          const result = await apiRequest(`/api/vehicles/${vehicleId}`, "PATCH", { status: next });
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(`Marked as ${next}.`);
          router.refresh();
        })
      }
    >
      <SelectTrigger size="sm" className="w-32" aria-label="Vehicle status"><SelectValue>{humanize(status)}</SelectValue></SelectTrigger>
      <SelectContent>
        {["available", "pending", "sold"].map((value) => <SelectItem key={value} value={value}>{humanize(value)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
