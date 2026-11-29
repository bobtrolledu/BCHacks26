import { MatchDetails } from "@/components/inventory/match-details";
import { StatusBadge, TierBadge } from "@/components/shared/badges";
import { VehiclePhoto } from "@/components/shared/vehicle-photo";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/format";
import type { MatchPair } from "@/lib/matching/service";
import { OpportunityAction } from "./opportunity-action";

/** One customer–vehicle pair: who, which car, what it costs, why it fits, and the one thing to do next. The full reasons and evidence are in the opportunity. */
export function MatchCard({ card, fitsQuestion }: {
  card: MatchPair;
  /** For a vague question read as traits: which of them this car has, with the listing words. */
  fitsQuestion?: string;
}) {
  return (
    <Card className="h-full overflow-hidden pt-0">
      <VehiclePhoto imageUrl={card.vehicle.imageUrl} alt={card.vehicle.label} className="aspect-[16/9]">
        <div className="absolute right-2 top-2 rounded-full bg-background/90"><TierBadge tier={card.tier} /></div>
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
        <p className="text-sm text-muted-foreground">{card.summary}</p>
        {fitsQuestion && <p className="text-xs"><span className="font-medium">Fits your question:</span> <span className="text-muted-foreground">{fitsQuestion}</span></p>}
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <OpportunityAction
            customerId={card.customer.id} vehicleId={card.vehicle.id} customerName={card.customer.name}
            vehicleLabel={card.vehicle.label} opportunity={card.opportunity} details={<MatchDetails result={card.result} />}
          />
        </div>
      </CardContent>
    </Card>
  );
}
