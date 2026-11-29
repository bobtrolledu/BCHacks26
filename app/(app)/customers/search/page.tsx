import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CustomerSearch } from "@/components/search/customer-search";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <>
      <Link href="/customers" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" aria-hidden />
        All customers
      </Link>
      <PageHeader
        title="Find by what they said"
        description="Find customers by what they said they want. Ask in plain language; every result shows the customer's own words as evidence."
      />
      <CustomerSearch />
    </>
  );
}
