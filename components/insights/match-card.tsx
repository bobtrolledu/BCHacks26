import { MatchDetails } from "@/components/inventory/match-details";
import { ScoreBadge, StatusBadge } from "@/components/shared/badges";
import { VehiclePhoto } from "@/components/shared/vehicle-photo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { formatMoney } from "@/lib/format";
import type { MatchCard as MatchCardData } from "@/lib/insights/match-cards";
import { OpportunityAction } from "./opportunity-action";

/** One customer–vehicle pair: who, which car, what it costs, why it fits, and the one thing to do next. */
export function MatchCard({ card }: { card: MatchCardData }) {
  const details = <MatchDetails result={card.result} />;
  return (
    <Card className="h-full overflow-hidden pt-0">
      <VehiclePhoto imageUrl={card.vehicle.imageUrl} alt={card.vehicle.label} className="aspect-[16/9]">
        <div className="absolute right-2 top-2 rounded-full bg-background/90"><ScoreBadge score={card.score} /></div>
      </VehiclePhoto>
      <CardContent className="flex h-full flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <p className="font-medium">{card.customer.name}</p>
          {card.opportunity && <StatusBadge value={card.opportunity.status} />}
        </div>
        <div>
          <p className="text-sm">{card.vehicle.label}</p>
          <p className="font-heading text-xl font-medium tabular-nums text-primary">{formatMoney(card.vehicle.price)}</p>
        </div>
        <p className="text-sm text-muted-foreground">{card.explanation}</p>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <OpportunityAction
            customerId={card.customer.id} vehicleId={card.vehicle.id} customerName={card.customer.name}
            vehicleLabel={card.vehicle.label} opportunity={card.opportunity} details={details}
          />
          <Sheet>
            <SheetTrigger asChild>
              <Button size="sm" variant="ghost">Details</Button>
            </SheetTrigger>
            <SheetContent className="w-full overflow-y-auto sm:max-w-md">
              <SheetHeader>
                <SheetTitle>{card.customer.name} and the {card.vehicle.label}</SheetTitle>
                <SheetDescription>Why this fits, with the customer&apos;s own words.</SheetDescription>
              </SheetHeader>
              <div className="px-4 pb-4">{details}</div>
            </SheetContent>
          </Sheet>
        </div>
      </CardContent>
    </Card>
  );
}
