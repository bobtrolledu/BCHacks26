import type { Metadata } from "next";
import { Suspense } from "react";
import { Car } from "lucide-react";
import { AddVehicleDialog } from "@/components/inventory/add-vehicle-dialog";
import { PotentialBuyersSheet } from "@/components/inventory/potential-buyers-sheet";
import { VehicleStatusSelect } from "@/components/inventory/vehicle-status-select";
import { MarketplacePublishToggle } from "@/components/marketplace/publish-toggle";
import { PageHeader } from "@/components/layout/page-header";
import { CsvImportDialog } from "@/components/shared/csv-import-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { Pagination } from "@/components/shared/pagination";
import { TableSkeleton } from "@/components/shared/skeletons";
import { SearchFilter, SelectFilter } from "@/components/shared/url-filters";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AGING_DAYS, VEHICLE_PAGE_SIZE, listVehicles, vehicleFiltersSchema } from "@/lib/db/vehicles";
import { daysSince, formatMoney, formatNumber } from "@/lib/format";
import { BODY_TYPES } from "@/lib/matching/normalize";
import { computeMatches } from "@/lib/matching/run";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Inventory" };

type SearchParams = Record<string, string | string[] | undefined>;

async function InventoryTable({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const raw = await searchParams;
  const params = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Array.isArray(value) ? value[0] : value]));
  const filters = vehicleFiltersSchema.parse(params);
  const supabase = await createClient();
  const [vehicles, matches] = await Promise.all([listVehicles(supabase, filters), computeMatches(supabase)]);
  const listingIds = vehicles.rows.length
    ? await supabase.from("marketplace_listings").select("vehicle_id").in("vehicle_id", vehicles.rows.map((vehicle) => vehicle.id))
    : { data: [], error: null };
  if (listingIds.error) throw new Error(`Could not load public listing status: ${listingIds.error.message}`);
  const publishedIds = new Set((listingIds.data ?? []).map((listing) => listing.vehicle_id));

  const buyerCounts = new Map<string, number>();
  for (const match of matches) buyerCounts.set(match.vehicle.id, (buyerCounts.get(match.vehicle.id) ?? 0) + 1);

  if (vehicles.rows.length === 0) {
    return <EmptyState icon={Car} title="No vehicles match these filters" description="Clear a filter, or add vehicles one at a time or by CSV." />;
  }

  return (
    <>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Vehicle</TableHead>
              <TableHead className="text-right">Price</TableHead>
              <TableHead className="text-right">Mileage</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Engine</TableHead>
              <TableHead>Days in inventory</TableHead>
              <TableHead>Potential buyers</TableHead>
              <TableHead>Public marketplace</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {vehicles.rows.map((vehicle) => {
              const days = daysSince(vehicle.acquired_at) ?? 0;
              const label = `${vehicle.year} ${vehicle.make} ${vehicle.model}`;
              return (
                <TableRow key={vehicle.id}>
                  <TableCell className="max-w-xs whitespace-normal">
                    <p className="font-medium">{label} <span className="font-normal text-muted-foreground">{vehicle.trim}</span></p>
                    <p className="text-xs text-muted-foreground">
                      {vehicle.stock_number ? `Stock ${vehicle.stock_number} · ` : ""}{vehicle.exterior_color ?? "Colour not recorded"}
                    </p>
                    {vehicle.features.length > 0 && (
                      <p className="mt-1 text-xs text-muted-foreground" title={vehicle.description ?? undefined}>
                        {vehicle.features.slice(0, 4).join(", ")}{vehicle.features.length > 4 ? ` +${vehicle.features.length - 4} more` : ""}
                      </p>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(vehicle.price)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(vehicle.mileage)} km</TableCell>
                  <TableCell>
                    {vehicle.body_type === "suv" ? "SUV" : vehicle.body_type.charAt(0).toUpperCase() + vehicle.body_type.slice(1)} · {vehicle.drivetrain}
                    <p className="text-xs text-muted-foreground">{vehicle.fuel_type}</p>
                  </TableCell>
                  <TableCell className="max-w-40 whitespace-normal text-xs">{vehicle.engine ?? "—"}</TableCell>
                  <TableCell>
                    <span className="tabular-nums">{days}</span>
                    {vehicle.status === "available" && days >= AGING_DAYS && (
                      <Badge variant="outline" className="ml-2 border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-300">Aging</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {vehicle.status === "available"
                      ? <PotentialBuyersSheet vehicleId={vehicle.id} vehicleLabel={label} count={buyerCounts.get(vehicle.id) ?? 0} />
                      : <span className="text-muted-foreground">—</span>}
                  </TableCell>
                  <TableCell>
                    <MarketplacePublishToggle
                      vehicleId={vehicle.id}
                      published={publishedIds.has(vehicle.id)}
                      available={vehicle.status === "available"}
                    />
                  </TableCell>
                  <TableCell><VehicleStatusSelect vehicleId={vehicle.id} status={vehicle.status} /></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      <Pagination page={filters.page} pageSize={VEHICLE_PAGE_SIZE} total={vehicles.total} pathname="/admin/inventory" searchParams={params} />
    </>
  );
}

export default function InventoryPage({ searchParams }: PageProps<"/admin/inventory">) {
  return (
    <>
      <PageHeader
        title="Inventory"
        description="What is on the lot, oldest first. Open a vehicle's buyers to see which customers it suits."
        actions={
          <div className="flex gap-2">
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
          <SelectFilter param="status" label="Status" options={[
            { value: "available", label: "Available" }, { value: "pending", label: "Pending" }, { value: "sold", label: "Sold" },
          ]} />
          <SelectFilter param="body" label="Body type" options={BODY_TYPES.map((type) => ({ value: type, label: type === "suv" ? "SUV" : type.charAt(0).toUpperCase() + type.slice(1) }))} />
          <SelectFilter param="age" label="Age" options={[
            { value: "aging", label: `Aging (${AGING_DAYS}+ days)` }, { value: "fresh", label: `Under ${AGING_DAYS} days` },
          ]} />
        </Suspense>
      </div>
      <Suspense fallback={<TableSkeleton />}>
        <InventoryTable searchParams={searchParams} />
      </Suspense>
    </>
  );
}
