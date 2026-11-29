import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/layout/page-header";
import { AccountNotLinked } from "@/components/portal/account-not-linked";
import { PreferencesForm } from "@/components/portal/preferences-form";
import { TableSkeleton } from "@/components/shared/skeletons";
import { getPortalCustomer } from "@/lib/auth/session";
import { getPortalPreferences, listPortalMakes } from "@/lib/portal/data";

export const metadata: Metadata = { title: "What I want" };

async function Form() {
  const customer = await getPortalCustomer();
  if (!customer) return <AccountNotLinked />;
  const [initial, makes] = await Promise.all([getPortalPreferences(customer), listPortalMakes(customer)]);
  return <PreferencesForm initial={initial} makes={makes} />;
}

/** One short form where the customer says what they are looking for. Their answers drive the "For you" page. */
export default function PortalPreferencesPage() {
  return (
    <>
      <PageHeader
        title="What I want"
        description="Answer what you know and skip the rest. We use this to show you vehicles that fit, and your salesperson sees it too."
      />
      <Suspense fallback={<TableSkeleton rows={4} />}>
        <Form />
      </Suspense>
    </>
  );
}
