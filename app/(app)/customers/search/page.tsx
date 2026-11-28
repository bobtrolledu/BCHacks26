import type { Metadata } from "next";
import { CustomerSearch } from "@/components/search/customer-search";
import { PageHeader } from "@/components/layout/page-header";

export const metadata: Metadata = { title: "Search" };

export default function SearchPage() {
  return (
    <>
      <PageHeader
        title="Customer search"
        description="Find customers by what they said they want. Ask in plain language; every result shows the customer's own words as evidence."
      />
      <CustomerSearch />
    </>
  );
}
