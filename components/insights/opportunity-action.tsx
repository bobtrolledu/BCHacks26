"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useTransition, type ReactNode } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { OpportunityStatusSelect } from "@/components/customers/opportunity-status-select";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { apiRequest } from "@/lib/api/client";

/**
 * The one action on a match card: open the saved opportunity, or create it.
 * Creating is guarded twice: the button ignores clicks while a request is in
 * flight, and the database allows one opportunity per customer and vehicle,
 * so repeated clicks always land on the same record.
 */
export function OpportunityAction({ customerId, vehicleId, customerName, vehicleLabel, opportunity, details }: {
  customerId: string;
  vehicleId: string;
  customerName: string;
  vehicleLabel: string;
  opportunity: { id: string; status: string } | null;
  /** Reasons, cautions and evidence, rendered on the server. */
  details: ReactNode;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const inFlight = useRef(false);

  if (opportunity) {
    return (
      <Sheet>
        <SheetTrigger asChild>
          <Button size="sm">Open opportunity</Button>
        </SheetTrigger>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          <SheetHeader>
            <SheetTitle>{customerName}</SheetTitle>
            <SheetDescription>Opportunity for the {vehicleLabel}</SheetDescription>
          </SheetHeader>
          <div className="flex flex-col gap-4 px-4 pb-4">
            <div className="flex items-center gap-3">
              <span className="text-sm text-muted-foreground">Status</span>
              <OpportunityStatusSelect opportunityId={opportunity.id} status={opportunity.status} />
            </div>
            {details}
            <Button asChild variant="outline"><Link href={`/customers/${customerId}`}>Open {customerName}&apos;s page</Link></Button>
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  function create() {
    if (inFlight.current) return;
    inFlight.current = true;
    startTransition(async () => {
      const result = await apiRequest<{ id: string; created: boolean }>("/api/opportunities", "POST", { customerId, vehicleId });
      inFlight.current = false;
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(result.data.created ? `Opportunity created for ${customerName}.` : "This opportunity already existed.");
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
