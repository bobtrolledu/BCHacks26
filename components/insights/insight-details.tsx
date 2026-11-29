import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CreateOpportunityButton } from "@/components/customers/create-opportunity-button";
import { ScoreBadge } from "@/components/shared/badges";
import { EvidenceQuote } from "@/components/shared/evidence-quote";
import { Badge } from "@/components/ui/badge";
import type { InsightResult } from "@/lib/insights/types";

/** The structured body of an insight: customers, vehicles, evidence and next step. */
export function InsightDetails({ result }: { result: InsightResult }) {
  return (
    <div className="flex flex-col gap-5">
      <div className="rounded-md border border-blue-400/30 bg-blue-400/10 p-3">
        <p className="text-xs font-medium text-blue-700 dark:text-blue-300">Suggested next action</p>
        <p className="mt-0.5 flex items-start gap-1.5 text-sm text-blue-700 dark:text-blue-300">
          <ArrowRight className="mt-0.5 size-4 shrink-0" aria-hidden />
          {result.suggestedAction}
        </p>
      </div>

      {result.customers.length > 0 && (
        <section>
          <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Customers{result.count > result.customers.length ? ` (showing ${result.customers.length} of ${result.count})` : ""}
          </h4>
          <ul className="divide-y rounded-md border">
            {result.customers.map((customer) => (
              <li key={customer.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <div className="min-w-0">
                  <Link href={`/customers/${customer.id}`} className="text-sm font-medium hover:underline">{customer.name}</Link>
                  <p className="text-xs text-muted-foreground">{customer.detail}</p>
                </div>
                {customer.bestMatch && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-muted-foreground">{customer.bestMatch.label}</span>
                    <ScoreBadge score={customer.bestMatch.score} />
                    {customer.bestMatch.hasOpportunity
                      ? <Badge variant="outline">Opportunity exists</Badge>
                      : <CreateOpportunityButton customerId={customer.id} vehicleId={customer.bestMatch.vehicleId} />}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.vehicles.length > 0 && (
        <section>
          <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Related vehicles</h4>
          <ul className="grid gap-2 sm:grid-cols-2">
            {result.vehicles.map((vehicle) => (
              <li key={vehicle.id} className="rounded-md border px-3 py-2">
                <p className="text-sm font-medium">{vehicle.label}</p>
                <p className="text-xs text-muted-foreground">{vehicle.detail}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {result.evidence.length > 0 && (
        <section>
          <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">Supporting evidence</h4>
          <div className="flex flex-col gap-2">
            {result.evidence.map((evidence) => (
              <Link key={`${evidence.customerId}-${evidence.quote}`} href={`/customers/${evidence.customerId}#conversation-${evidence.conversationId}`}>
                <EvidenceQuote excerpt={evidence.quote} source={evidence.customerName} />
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
