import type { Metadata } from "next";
import { Search } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/empty-state";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <>
      <PageHeader title="Customer search" description="Ask in plain language to find customers by what they said they wanted." />
      <EmptyState icon={Search} title="Search is not available yet" description="Natural-language search arrives with conversation intelligence." />
    </>
  );
}
