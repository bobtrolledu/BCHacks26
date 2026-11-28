import type { Metadata } from "next";
import { Bell } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Alerts" };

export default function AlertsPage() {
  return (
    <>
      <PageHeader title="Customer alerts" description="Saved vehicle preferences that notify the salesperson when inventory matches." />
      <EmptyState icon={Bell} title="No alerts yet" description="Saved alerts will be listed here." />
    </>
  );
}
