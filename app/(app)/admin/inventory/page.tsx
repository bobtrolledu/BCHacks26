import type { Metadata } from "next";
import { Car } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Inventory" };

export default function InventoryPage() {
  return (
    <>
      <PageHeader title="Inventory" description="Vehicles in stock, with days on the lot and potential buyers." />
      <EmptyState icon={Car} title="No vehicles yet" description="Vehicles will be listed here." />
    </>
  );
}
