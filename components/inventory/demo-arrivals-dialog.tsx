"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Truck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { apiRequest } from "@/lib/api/client";
import { formatMoney } from "@/lib/format";

export interface DemoArrivalOption {
  key: string;
  label: string;
  detail: string;
  price: number;
  preparedFor: string;
  inStock: boolean;
}

/** Lists the prepared demo arrivals and adds one to inventory with a click. */
export function DemoArrivalsDialog({ arrivals }: { arrivals: DemoArrivalOption[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [adding, setAdding] = useState<string | null>(null);

  function add(arrival: DemoArrivalOption) {
    setAdding(arrival.key);
    startTransition(async () => {
      const result = await apiRequest("/api/vehicles/demo-arrivals", "POST", { key: arrival.key });
      setAdding(null);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`${arrival.label} added. Matching customers are being found now.`);
      router.refresh();
    });
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline">
          <Truck className="size-4" aria-hidden />
          Demo arrivals
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Demo arrivals</DialogTitle>
          <DialogDescription>
            Invented vehicles prepared for the demo. Adding one works like adding a vehicle by hand: matching customers become opportunities and the manager is notified.
          </DialogDescription>
        </DialogHeader>
        {arrivals.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No demo arrivals are prepared.</p>
        ) : (
          <ul className="divide-y">
            {arrivals.map((arrival) => (
              <li key={arrival.key} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{arrival.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{arrival.detail} · {formatMoney(arrival.price)}</p>
                  <p className="text-xs text-muted-foreground">Prepared for {arrival.preparedFor}</p>
                </div>
                <Button size="sm" disabled={arrival.inStock || pending} onClick={() => add(arrival)}>
                  {arrival.inStock ? "In stock" : adding === arrival.key ? "Adding…" : "Add to inventory"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
