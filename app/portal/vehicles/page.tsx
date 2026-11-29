import type { Metadata } from "next";
import { Suspense } from "react";
import { Car } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { AccountNotLinked } from "@/components/portal/account-not-linked";
import { VehicleCard } from "@/components/portal/vehicle-card";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { SelectFilter } from "@/components/shared/url-filters";
import { getPortalCustomer } from "@/lib/auth/session";
import { daysSince } from "@/lib/format";
import { BODY_TYPES } from "@/lib/matching/normalize";
import { NEW_ARRIVAL_DAYS, PORTAL_PAGE_SIZE, listPortalVehicles, listRequestedVehicleIds, portalVehicleFiltersSchema } from "@/lib/portal/data";
import { BODY_TYPE_LABELS } from "@/lib/portal/preferences-form";

export const metadata: Metadata = { title: "All vehicles" };

type SearchParams = Record<string, string | string[] | undefined>;

const PRICE_LIMITS = [50000, 100000, 200000, 400000];

async function Vehicles({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const filters = portalVehicleFiltersSchema.parse(params);
  const customer = await getPortalCustomer();
  if (!customer) return <AccountNotLinked />;
  const [{ rows, total }, requested] = await Promise.all([listPortalVehicles(customer, filters), listRequestedVehicleIds(customer)]);

  if (rows.length === 0) {
    return <EmptyState icon={Car} title="No vehicles match these filters" description="Clear a filter to see more of what is for sale." />;
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((vehicle) => (
          <VehicleCard
            key={vehicle.id}
            requested={requested.has(vehicle.id)}
            vehicle={{
              id: vehicle.id, title: `${vehicle.year} ${vehicle.make} ${vehicle.model}`, trim: vehicle.trim, price: vehicle.price,
              mileage: vehicle.mileage, bodyType: vehicle.body_type, drivetrain: vehicle.drivetrain,
              isNew: (daysSince(vehicle.acquired_at) ?? Infinity) <= NEW_ARRIVAL_DAYS, imageUrl: vehicle.image_url,
            }}
          />
        ))}
      </div>
      <Pagination page={filters.page} pageSize={PORTAL_PAGE_SIZE} total={total} pathname="/portal/vehicles" searchParams={params} />
    </>
  );
}

/** Everything the dealership has for sale, newest arrivals first, with two filters. */
export default function PortalVehiclesPage({ searchParams }: PageProps<"/portal/vehicles">) {
  return (
    <>
      <PageHeader title="All vehicles" description="Everything for sale right now, newest arrivals first." />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <Suspense fallback={null}>
          <SelectFilter param="body" label="Type" options={BODY_TYPES.map((type) => ({ value: type, label: BODY_TYPE_LABELS[type] }))} />
          <SelectFilter param="max" label="Price" options={PRICE_LIMITS.map((limit) => ({ value: String(limit), label: `Up to $${limit.toLocaleString("en-US")}` }))} />
        </Suspense>
      </div>
      <Suspense fallback={<CardGridSkeleton cards={6} />}>
        <Vehicles searchParams={searchParams} />
      </Suspense>
    </>
  );
}
