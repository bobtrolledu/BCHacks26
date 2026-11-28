import type { Metadata } from "next";
import { Link2 } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Matches" };

export default function MatchesPage() {
  return (
    <>
      <PageHeader title="Vehicle matches" description="Customers matched to vehicles currently in inventory." />
      <EmptyState icon={Link2} title="No matches yet" description="Matches between customers and inventory will be listed here." />
    </>
  );
}
