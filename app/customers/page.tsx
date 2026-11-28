import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Customers" };

export default function CustomersPage() {
  return (
    <PageHeader
      title="Customer Intelligence"
      description="Customer profiles, conversation history, preferences and vehicle matches."
    />
  );
}
