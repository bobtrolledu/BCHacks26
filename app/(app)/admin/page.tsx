import type { Metadata } from "next";
import { LayoutDashboard } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Overview" };

export default function OverviewPage() {
  return (
    <>
      <PageHeader title="Dealership overview" description="Leads, inventory and opportunities at a glance." />
      <EmptyState icon={LayoutDashboard} title="No data yet" description="Dashboard figures appear once customers and inventory exist." />
    </>
  );
}
