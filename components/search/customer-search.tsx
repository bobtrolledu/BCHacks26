"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { Info, Search, SearchX } from "lucide-react";
import { StatusBadge } from "@/components/shared/badges";
import { EmptyState } from "@/components/shared/empty-state";
import { EvidenceQuote } from "@/components/shared/evidence-quote";
import { TableSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiRequest } from "@/lib/api/client";
import { formatDate, formatMoney, formatRelative } from "@/lib/format";
import type { SearchResponse } from "@/lib/search/hybrid";

const EXAMPLES = [
  "Find customers who wanted an AWD performance sedan under $80,000 but never purchased",
  "Customers interested in Porsche 911s who never purchased",
  "Who was looking for AWD SUVs?",
  "Customers who postponed their purchase",
];

/** One customer found by search, with the evidence that explains why. */
export function SearchResultCard({ result }: { result: SearchResponse["results"][number] }) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <Link href={`/customers/${result.customerId}`} className="font-semibold hover:underline">{result.name}</Link>
            <p className="text-xs text-muted-foreground">
              {result.assignedTo ?? "Unassigned"} · Last contact {formatRelative(result.lastContactedAt).toLowerCase()}
              {result.budgetMax !== null && ` · Budget up to ${formatMoney(result.budgetMax)}`}
            </p>
          </div>
          <div className="flex gap-1.5">
            <StatusBadge value={result.status} />
            {result.purchaseIntent && <StatusBadge value={result.purchaseIntent} label={`${result.purchaseIntent} intent`} />}
          </div>
        </div>
        {result.summary && <p className="text-sm">{result.summary}</p>}
        {result.evidence.length > 0 ? (
          <div className="flex flex-col gap-2">
            {result.evidence.map((evidence) => (
              <Link key={`${evidence.conversationId}-${evidence.quote}`} href={`/customers/${result.customerId}#conversation-${evidence.conversationId}`}>
                <EvidenceQuote excerpt={evidence.quote} source={`Conversation on ${formatDate(evidence.occurredAt)}`} />
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Matched on profile details. Open the profile to see the conversations.</p>
        )}
      </CardContent>
    </Card>
  );
}

/** Natural-language search box with results and the evidence behind each one. */
export function CustomerSearch() {
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState<SearchResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3) return;
    setQuery(trimmed);
    startTransition(async () => {
      const result = await apiRequest<SearchResponse>("/api/search", "POST", { query: trimmed });
      if (result.ok) {
        setResponse(result.data);
        setError(null);
      } else {
        setResponse(null);
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); run(query); }}>
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            aria-label="Search question"
            placeholder="Describe the customers you are looking for"
            value={query}
            maxLength={400}
            onChange={(event) => setQuery(event.target.value)}
            className="h-10 pl-9"
          />
        </div>
        <Button type="submit" className="h-10" disabled={pending || query.trim().length < 3}>
          {pending ? "Searching…" : "Search"}
        </Button>
      </form>

      {!response && !pending && !error && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">Try one of these</p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <Button key={example} variant="outline" size="sm" className="h-auto whitespace-normal py-1.5 text-left" onClick={() => run(example)}>
                {example}
              </Button>
            ))}
          </div>
        </div>
      )}

      {pending && <TableSkeleton rows={4} />}
      {error && !pending && <p role="alert" className="rounded-md border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}

      {response && !pending && (
        <>
          <div className="rounded-md border bg-muted/40 p-3">
            <p className="text-xs font-medium text-muted-foreground">How your question was understood</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {response.understoodAs.length > 0
                ? response.understoodAs.map((item) => <Badge key={item} variant="outline" className="bg-background">{item}</Badge>)
                : <span className="text-sm">No specific filters. Matching on the meaning and wording of conversations.</span>}
            </div>
            {response.notes.map((note) => (
              <p key={note} className="mt-2 flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                {note}
              </p>
            ))}
          </div>

          {response.results.length === 0 ? (
            <EmptyState icon={SearchX} title="No customers found" description="No customer on record matches that description. Try fewer conditions or different wording." />
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                {response.results.length} {response.results.length === 1 ? "customer" : "customers"} found
              </p>
              <div className="grid gap-3 xl:grid-cols-2">
                {response.results.map((result) => <SearchResultCard key={result.customerId} result={result} />)}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
