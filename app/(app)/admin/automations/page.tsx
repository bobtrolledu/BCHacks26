import type { Metadata } from "next";
import { Zap } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Automations" };

export default function AutomationsPage() {
  return (
    <>
      <PageHeader title="Automations" description="Rules that create opportunities and follow-up tasks for you." />
      <EmptyState icon={Zap} title="No automations yet" description="Automation rules will be listed here." />
    </>
  );
}
