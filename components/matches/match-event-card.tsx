import Link from "next/link";
import { Car, PencilLine, UserPlus } from "lucide-react";
import { CreateOpportunityButton } from "@/components/customers/create-opportunity-button";
import { ScoreBadge, StatusBadge } from "@/components/shared/badges";
import { VehiclePhoto } from "@/components/shared/vehicle-photo";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { MatchEventRow } from "@/lib/db/match-events";
import { formatMoney, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";

const TRIGGERS = {
  vehicle_added: { icon: Car, text: (vehicle: string) => `The ${vehicle} arrived in stock` },
  customer_signed_up: { icon: UserPlus, text: () => "New customer signed up" },
  preferences_updated: { icon: PencilLine, text: () => "Customer updated what they want" },
} as const;

/** One match as it was found: who, which car, why, and what caused it. */
export function MatchEventCard({ event, isNew }: { event: MatchEventRow; isNew: boolean }) {
  const customer = event.customers;
  const vehicle = event.vehicles;
  if (!customer || !vehicle) return null;
  const name = `${customer.first_name} ${customer.last_name}`;
  const label = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
  const trigger = TRIGGERS[event.trigger];
  const TriggerIcon = trigger.icon;

  return (
    <Card className={cn("overflow-hidden py-0 sm:flex-row sm:gap-0", isNew && "border-primary/60 ring-1 ring-primary/30")}>
      <VehiclePhoto imageUrl={vehicle.image_url} alt={`${label}${vehicle.trim ? ` ${vehicle.trim}` : ""}`} className="sm:w-56 sm:shrink-0">
        {isNew && <Badge className="absolute left-2 top-2">New</Badge>}
      </VehiclePhoto>
      <CardContent className="flex min-w-0 flex-1 flex-col gap-3 py-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5"><TriggerIcon className="size-3.5" aria-hidden />{trigger.text(label)}</span>
          <span aria-hidden>·</span>
          <time dateTime={event.created_at}>{formatRelative(event.created_at)}</time>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="font-medium leading-snug">
              <Link href={`/customers/${customer.id}`} className="hover:underline">{name}</Link>
              <span className="text-muted-foreground"> and the </span>
              {label}
            </p>
            <p className="text-xs text-muted-foreground">
              {[vehicle.trim, formatMoney(vehicle.price), customer.status === "dormant" ? "Customer was dormant" : null].filter(Boolean).join(" · ")}
            </p>
          </div>
          <ScoreBadge score={event.score} />
        </div>
        {event.reasons.length > 0 && (
          <ul className="flex flex-wrap gap-1.5">
            {event.reasons.map((reason) => <li key={reason}><Badge variant="secondary" className="h-auto whitespace-normal text-left font-normal">{reason}</Badge></li>)}
          </ul>
        )}
        {event.evidence_quote && (
          <blockquote className="border-l-2 border-primary/50 pl-3 text-sm italic text-muted-foreground">“{event.evidence_quote}”</blockquote>
        )}
        <div className="mt-auto flex flex-wrap items-center gap-2">
          {event.opportunities ? (
            <>
              <span className="text-xs text-muted-foreground">Opportunity</span>
              <StatusBadge value={event.opportunities.status} />
            </>
          ) : vehicle.status === "available" ? (
            <CreateOpportunityButton customerId={customer.id} vehicleId={vehicle.id} />
          ) : (
            <StatusBadge value={vehicle.status} label={`Vehicle ${vehicle.status}`} />
          )}
          <Link href={`/customers/${customer.id}`} className="ml-auto text-sm font-medium text-primary hover:underline">Open customer</Link>
        </div>
      </CardContent>
    </Card>
  );
}
