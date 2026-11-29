import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Car, ClipboardList } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AccountNotLinked } from "@/components/portal/account-not-linked";
import { VehicleCard } from "@/components/portal/vehicle-card";
import { EmptyState } from "@/components/shared/empty-state";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { Button } from "@/components/ui/button";
import { getPortalCustomer } from "@/lib/auth/session";
import { daysSince } from "@/lib/format";
import { NEW_ARRIVAL_DAYS, getPortalMatches, listRequestedVehicleIds } from "@/lib/portal/data";

export const metadata: Metadata = { title: "For you" };

const MAX_REASONS = 3;

async function Matches() {
  const customer = await getPortalCustomer();
  if (!customer) return <AccountNotLinked />;
  const [matches, requested] = await Promise.all([getPortalMatches(customer), listRequestedVehicleIds(customer)]);

  if (matches.length === 0) {
    return (
      <EmptyState
        icon={ClipboardList}
        title="Nothing fits yet"
        description="Tell us what you are looking for, or widen it a little, and matching vehicles will appear here as they arrive."
        action={<Button asChild><Link href="/portal/preferences">Say what I want</Link></Button>}
      />
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {matches.map((match) => (
        <VehicleCard
          key={match.vehicle.id}
          requested={requested.has(match.vehicle.id)}
          reasons={match.result.reasons.slice(0, MAX_REASONS).map((reason) => reason.text.replace(/^Customer asked/, "You asked").replace(/the customer asked about/, "you asked about").replace("the stated budget", "your budget"))}
          vehicle={{
            id: match.vehicle.id, title: match.vehicle.label, trim: match.vehicle.trim, price: match.vehicle.price,
            mileage: match.vehicle.mileage, bodyType: match.vehicle.bodyType, drivetrain: match.vehicle.drivetrain,
            isNew: (daysSince(match.vehicle.acquiredAt) ?? Infinity) <= NEW_ARRIVAL_DAYS, imageUrl: match.vehicle.imageUrl,
          }}
        />
      ))}
    </div>
  );
}

/** The customer's home: vehicles in stock that fit what they asked for, best fit first. */
export default function PortalHomePage() {
  return (
    <>
      <PageHeader
        title="For you"
        description="Vehicles in stock that fit what you told us, best fit first. Tap “I'm interested” and the dealership will contact you."
        actions={<Button asChild variant="outline"><Link href="/portal/vehicles"><Car className="size-4" aria-hidden /> Browse everything</Link></Button>}
      />
      <Suspense fallback={<CardGridSkeleton cards={3} />}>
        <Matches />
      </Suspense>
    </>
  );
}
