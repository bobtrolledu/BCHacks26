import { Car } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney, formatNumber } from "@/lib/format";
import { BODY_TYPE_LABELS } from "@/lib/portal/preferences-form";
import { InterestButton } from "./interest-button";

export interface PortalVehicle {
  id: string;
  title: string;
  trim: string | null;
  price: number;
  mileage: number;
  bodyType: string;
  drivetrain: string;
  isNew: boolean;
  imageUrl: string | null;
}

/** One vehicle as a customer sees it: what it is, what it costs, why it fits them, and one button. */
export function VehicleCard({ vehicle, reasons, requested }: { vehicle: PortalVehicle; reasons?: string[]; requested: boolean }) {
  const bodyLabel = BODY_TYPE_LABELS[vehicle.bodyType as keyof typeof BODY_TYPE_LABELS] ?? vehicle.bodyType;
  return (
    <Card className="h-full overflow-hidden pt-0">
      <div className="relative aspect-[4/3] bg-muted">
        {vehicle.imageUrl ? (
          // A plain <img>: the photo loads straight from the listing's own site and is never copied or re-served by this app.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={vehicle.imageUrl} alt={`${vehicle.title}${vehicle.trim ? ` ${vehicle.trim}` : ""}`} loading="lazy" className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-muted-foreground"><Car className="size-10" aria-hidden /></div>
        )}
        {vehicle.isNew && <Badge className="absolute left-3 top-3">New arrival</Badge>}
      </div>
      <CardContent className="flex h-full flex-col gap-3">
        <div>
          <h2 className="font-heading text-lg font-medium leading-snug">{vehicle.title}</h2>
          {vehicle.trim && <p className="text-sm text-muted-foreground">{vehicle.trim}</p>}
        </div>
        <p className="font-heading text-2xl font-medium tabular-nums text-primary">{formatMoney(vehicle.price)}</p>
        <p className="text-sm text-muted-foreground">
          {bodyLabel} · {vehicle.drivetrain} · {formatNumber(vehicle.mileage)} km
        </p>
        {reasons && reasons.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {reasons.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        )}
        <div className="mt-auto pt-2">
          <InterestButton vehicleId={vehicle.id} requested={requested} />
        </div>
      </CardContent>
    </Card>
  );
}
