import type { Metadata } from "next";
import { Suspense } from "react";
import { Car } from "lucide-react";
import { AddVehicleDialog } from "@/components/inventory/add-vehicle-dialog";
import { DemoArrivalsDialog } from "@/components/inventory/demo-arrivals-dialog";
import { PotentialBuyersSheet } from "@/components/inventory/potential-buyers-sheet";
import { VehicleStatusSelect } from "@/components/inventory/vehicle-status-select";
import { PageHeader } from "@/components/layout/page-header";
import { CsvImportDialog } from "@/components/shared/csv-import-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { CardGridSkeleton } from "@/components/shared/skeletons";
import { VehiclePhoto } from "@/components/shared/vehicle-photo";
import { SearchFilter, SelectFilter } from "@/components/shared/url-filters";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { AGING_DAYS, VEHICLE_PAGE_SIZE, existingStockNumbers, listVehicles, vehicleFiltersSchema } from "@/lib/db/vehicles";
import { DEMO_ARRIVALS } from "@/lib/demo/arrivals";
import { getServerEnv } from "@/lib/env/server";
import { daysSince, formatMoney } from "@/lib/format";
import { computeMatches } from "@/lib/matching/run";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inventory" };

type SearchParams = Record<string, string | string[] | undefined>;

async function InventoryCards({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const filters = vehicleFiltersSchema.parse(params);
  const supabase = await createClient();
  const [vehicles, matches] = await Promise.all([listVehicles(supabase, filters), computeMatches(supabase)]);

  const buyerCounts = new Map<string, number>();
  for (const match of matches) buyerCounts.set(match.vehicle.id, (buyerCounts.get(match.vehicle.id) ?? 0) + 1);

  if (vehicles.rows.length === 0) {
    return <EmptyState icon={Car} title="No vehicles match these filters" description="Clear a filter, or add vehicles one at a time or by CSV." />;
  }

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {vehicles.rows.map((vehicle) => {
          const days = daysSince(vehicle.acquired_at) ?? 0;
          const label = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
          return (
            <Card key={vehicle.id} className="overflow-hidden pt-0">
              <VehiclePhoto imageUrl={vehicle.image_url} alt={`${label}${vehicle.trim ? ` ${vehicle.trim}` : ""}`}>
                {vehicle.status === "available" && days >= AGING_DAYS && (
                  <Badge variant="outline" className="absolute left-2 top-2 border-amber-400/30 bg-background/90 text-amber-700 dark:text-amber-300">Aging · {days} days</Badge>
                )}
              </VehiclePhoto>
              <CardContent className="flex flex-col gap-2">
                <div>
                  <p className="font-medium leading-snug">{label}</p>
                  <p className="truncate text-xs text-muted-foreground">{[vehicle.trim, vehicle.stock_number && `Stock ${vehicle.stock_number}`].filter(Boolean).join(" · ")}</p>
                </div>
                <p className="font-heading text-xl font-medium tabular-nums text-primary">{formatMoney(vehicle.price)}</p>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <VehicleStatusSelect vehicleId={vehicle.id} status={vehicle.status} />
                  {vehicle.status === "available" && (
                    <PotentialBuyersSheet vehicleId={vehicle.id} vehicleLabel={label} count={buyerCounts.get(vehicle.id) ?? 0} />
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <Pagination page={filters.page} pageSize={VEHICLE_PAGE_SIZE} total={vehicles.total} pathname="/admin/inventory" searchParams={params} />
    </>
  );
}

/** The demo arrivals button, shown only when DEMO_ARRIVALS is on. */
async function DemoArrivals() {
  if (!getServerEnv().DEMO_ARRIVALS) return null;
  const inStock = await existingStockNumbers(await createClient(), DEMO_ARRIVALS.map((arrival) => arrival.vehicle.stock_number!));
  return (
    <DemoArrivalsDialog
      arrivals={DEMO_ARRIVALS.map(({ key, preparedFor, vehicle }) => ({
        key, preparedFor, price: vehicle.price, inStock: inStock.has(vehicle.stock_number!),
        label: `${vehicle.year} ${vehicle.make} ${vehicle.model}`,
        detail: [vehicle.trim, vehicle.drivetrain, vehicle.fuel_type].filter(Boolean).join(" · "),
      }))}
    />
  );
}

export default function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  return (
    <>
      <PageHeader
        title="Inventory"
        description="What is on the lot, oldest first. Change a vehicle's availability, or open its buyers to see who it suits."
        actions={
          <div className="flex flex-wrap gap-2">
            <Suspense fallback={null}>
              <DemoArrivals />
            </Suspense>
            <CsvImportDialog
              endpoint="/api/vehicles/import"
              buttonLabel="Import CSV"
              title="Import vehicles from CSV"
              description="Attributes are standardized on import, so “all-wheel drive” and “AWD” are stored the same way."
              columns="year, make, model, body_type, drivetrain, fuel_type, mileage, price, trim, engine, transmission, exterior_color, seats, stock_number, vin, features (separate with ;), description"
            />
            <AddVehicleDialog />
          </div>
        }
      />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Suspense fallback={null}>
          <SearchFilter placeholder="Search make, model or stock number" />
          <SelectFilter param="age" label="Age" options={[
            { value: "aging", label: `Aging (${AGING_DAYS}+ days)` }, { value: "fresh", label: `Under ${AGING_DAYS} days` },
          ]} />
        </Suspense>
      </div>
      <Suspense fallback={<CardGridSkeleton cards={8} />}>
        <InventoryCards searchParams={searchParams} />
      </Suspense>
    </>
  );
}
