"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api/client";
import { LEAD_STAGE_LABELS, LEAD_STAGES } from "@/lib/leads";

/** Inline lead-stage editor. */
export function LeadStageSelect({ customerId, stage, customerName }: { customerId: string; stage: string; customerName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <Select
      value={stage}
      disabled={pending}
      onValueChange={(next) =>
        startTransition(async () => {
          const result = await apiRequest(`/api/customers/${customerId}/lead-status`, "PATCH", { leadStatus: next });
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(next === "converted" ? `${customerName} marked as sold and taken off the board.` : `${customerName} moved to ${LEAD_STAGE_LABELS[next as keyof typeof LEAD_STAGE_LABELS]}.`);
          router.refresh();
        })
      }
    >
      <SelectTrigger size="sm" className="w-44" aria-label={`Lead stage for ${customerName}`}>
        <SelectValue>{LEAD_STAGE_LABELS[stage as keyof typeof LEAD_STAGE_LABELS] ?? stage}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {LEAD_STAGES.map((value) => <SelectItem key={value} value={value}>{LEAD_STAGE_LABELS[value]}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
