"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api/client";
import { humanize } from "@/lib/format";

const STATUSES = ["new", "contacted", "interested", "won", "lost", "dismissed"] as const;

/** Inline status editor for an opportunity. */
export function OpportunityStatusSelect({ opportunityId, status }: { opportunityId: string; status: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function update(next: string) {
    startTransition(async () => {
      const result = await apiRequest(`/api/opportunities/${opportunityId}`, "PATCH", { status: next });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Marked as ${humanize(next).toLowerCase()}.`);
      router.refresh();
    });
  }

  return (
    <Select value={status} onValueChange={update} disabled={pending}>
      <SelectTrigger size="sm" className="w-36" aria-label="Opportunity status"><SelectValue>{humanize(status)}</SelectValue></SelectTrigger>
      <SelectContent>
        {STATUSES.map((value) => (
          <SelectItem key={value} value={value}>{humanize(value)}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
