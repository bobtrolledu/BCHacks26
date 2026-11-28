import type { Metadata } from "next";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage() {
  return (
    <>
      <PageHeader title="Customers" description="Every customer, with their status, intent and matching vehicles." />
      <EmptyState icon={Users} title="No customers yet" description="Customers appear here once they are added or imported." />
    </>
  );
}
