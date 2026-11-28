import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Admin" };

export default function AdminPage() {
  return (
    <PageHeader
      title="Dealership Admin"
      description="Dashboard, AI insights, leads, inventory and automations."
    />
  );
}
