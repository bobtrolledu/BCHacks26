import type { Metadata } from "next";
import { Lightbulb } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Insights" };

export default function InsightsPage() {
  return (
    <>
      <PageHeader title="AI insights" description="Ask questions about your customers and inventory, and review opportunities found automatically." />
      <EmptyState icon={Lightbulb} title="No insights yet" description="Insights will be listed here." />
    </>
  );
}
