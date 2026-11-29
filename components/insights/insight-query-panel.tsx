"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import { BookmarkPlus, Info, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api/client";
import type { InsightQueryResponse, InsightResult } from "@/lib/insights/types";

const EXAMPLES = [
  "Find customers who wanted an AWD performance sedan under $100,000 but never purchased",
  "Find dormant customers who match current inventory",
  "Find vehicles with the highest potential customer demand",
];

/**
 * The URL for showing an answer as match cards: the customers (or vehicles) it
 * found, with the question kept as the label. Filters already set are kept.
 */
export function answerHref(pathname: string, current: URLSearchParams, question: string, result: Pick<InsightResult, "customers" | "vehicles">): string {
  const next = new URLSearchParams(current);
  for (const key of ["ids", "vehicles", "question", "page"]) next.delete(key);
  next.set("question", question);
  if (result.customers.length > 0) next.set("ids", result.customers.map((customer) => customer.id).join(","));
  else next.set("vehicles", (result.vehicles.length > 0 ? result.vehicles.map((vehicle) => vehicle.id) : ["none"]).join(","));
  return `${pathname}?${next.toString()}`;
}

/**
 * Ask a question in plain language. The answer filters the match cards below
 * to the customers (or vehicles) it found, and can be saved to re-run.
 */
export function InsightQueryPanel() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeQuestion = searchParams.get("question");
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState<InsightQueryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [frequency, setFrequency] = useState("weekly");
  const [pending, startTransition] = useTransition();
  const [saving, startSaving] = useTransition();

  function ask(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 3) return;
    setQuery(trimmed);
    startTransition(async () => {
      const result = await apiRequest<InsightQueryResponse>("/api/insights/query", "POST", { query: trimmed });
      setResponse(result.ok ? result.data : null);
      setError(result.ok ? null : result.error);
      if (result.ok) router.push(answerHref(pathname, new URLSearchParams(searchParams), trimmed, result.data.result));
    });
  }

  function save() {
    if (!response) return;
    startSaving(async () => {
      const result = await apiRequest("/api/insights", "POST", { query: response.query, frequency });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(frequency === "none" ? "Question saved." : `Question saved. It will re-run ${frequency}.`);
      router.refresh();
    });
  }

  function clear() {
    const next = new URLSearchParams(searchParams);
    for (const key of ["ids", "vehicles", "question", "page"]) next.delete(key);
    setResponse(null);
    setQuery("");
    router.push(next.size > 0 ? `${pathname}?${next.toString()}` : pathname);
  }

  return (
    <section aria-label="Ask a question" className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); ask(query); }}>
        <Sparkles className="mt-3 size-4 shrink-0 text-primary" aria-hidden />
        <Input
          aria-label="Ask about your customers and inventory"
          placeholder="Ask, for example: who wanted an AWD sedan under $100,000?"
          value={query}
          maxLength={400}
          onChange={(event) => setQuery(event.target.value)}
          className="h-10"
        />
        <Button type="submit" className="h-10" disabled={pending || query.trim().length < 3}>{pending ? "Working…" : "Ask"}</Button>
      </form>

      {!activeQuestion && !pending && (
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <Button key={example} variant="outline" size="sm" className="h-auto max-w-full whitespace-normal py-1.5 text-left text-xs" onClick={() => ask(example)}>
              {example}
            </Button>
          ))}
        </div>
      )}

      {error && !pending && <p role="alert" className="rounded-md border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}

      {activeQuestion && (
        <div className="flex flex-col gap-2 border-t pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm">
              <span className="text-muted-foreground">Showing the answer to </span>
              <span className="font-medium">&ldquo;{activeQuestion}&rdquo;</span>
              {response && response.query === activeQuestion && <span className="text-muted-foreground">: {response.result.summary}</span>}
            </p>
            <Button size="sm" variant="ghost" onClick={clear}><X className="size-4" aria-hidden /> Show all matches</Button>
          </div>
          {response && response.query === activeQuestion && (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-muted-foreground">Understood as:</span>
                {response.understoodAs.length > 0
                  ? response.understoodAs.map((item) => <Badge key={item} variant="outline">{item}</Badge>)
                  : <span className="text-xs">the meaning and wording of conversations</span>}
              </div>
              {response.notes.map((note) => (
                <p key={note} className="flex items-start gap-1.5 text-xs text-amber-700 dark:text-amber-300">
                  <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {note}
                </p>
              ))}
              <div className="flex flex-wrap items-center gap-2">
                <Select value={frequency} onValueChange={setFrequency}>
                  <SelectTrigger size="sm" className="w-36" aria-label="How often to re-run">
                    <SelectValue>{frequency === "none" ? "Don't re-run" : `Re-run ${frequency}`}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weekly">Re-run weekly</SelectItem>
                    <SelectItem value="daily">Re-run daily</SelectItem>
                    <SelectItem value="none">Don&apos;t re-run</SelectItem>
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" disabled={saving} onClick={save}>
                  <BookmarkPlus className="size-4" aria-hidden />
                  {saving ? "Saving…" : "Save question"}
                </Button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
