import type { Metadata } from "next";
import { Workflow } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Leads" };

export default function LeadsPage() {
  return (
    <>
      <PageHeader title="Lead management" description="Track every lead from first contact to sale." />
      <EmptyState icon={Workflow} title="No leads yet" description="Leads will be listed here." />
    </>
  );
}
