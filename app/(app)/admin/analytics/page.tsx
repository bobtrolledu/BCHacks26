import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Analytics" };

export default function AnalyticsPage() {
  return (
    <>
      <PageHeader title="Analytics" description="Trends across leads, inventory and opportunities." />
      <EmptyState icon={BarChart3} title="No analytics yet" description="Charts will appear here." />
    </>
  );
}
