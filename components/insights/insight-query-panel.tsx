"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { BookmarkPlus, Info, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { TableSkeleton } from "@/components/shared/skeletons";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api/client";
import type { InsightQueryResponse } from "@/lib/insights/types";
import { InsightDetails } from "./insight-details";

const EXAMPLES = [
  "Find customers who wanted an AWD performance sedan under $80,000 but never purchased",
  "Find customers interested in Porsche 911s who never purchased",
  "Find customers who were looking for AWD SUVs",
  "Find dormant customers who match current inventory",
  "Identify customers who postponed purchases",
  "Find vehicles with the highest potential customer demand",
];

/** Lets a manager ask a question and get a structured, saveable insight back. */
export function InsightQueryPanel() {
  const router = useRouter();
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
      toast.success(frequency === "none" ? "Insight saved." : `Insight saved. It will re-run ${frequency}.`);
      router.refresh();
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="size-4" aria-hidden />
          Ask about your customers and inventory
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); ask(query); }}>
          <Input
            aria-label="Insight question"
            placeholder="Find customers who…"
            value={query}
            maxLength={400}
            onChange={(event) => setQuery(event.target.value)}
            className="h-10"
          />
          <Button type="submit" className="h-10" disabled={pending || query.trim().length < 3}>{pending ? "Working…" : "Ask"}</Button>
        </form>

        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <Button key={example} variant="outline" size="sm" className="h-auto whitespace-normal py-1.5 text-left text-xs" disabled={pending} onClick={() => ask(example)}>
              {example}
            </Button>
          ))}
        </div>

        {pending && <TableSkeleton rows={4} />}
        {error && !pending && <p role="alert" className="rounded-md border border-red-400/30 bg-red-400/10 p-3 text-sm text-red-700 dark:text-red-300">{error}</p>}

        {response && !pending && (
          <div className="flex flex-col gap-4 border-t pt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-3xl font-semibold tabular-nums">{response.result.count}</p>
                <p className="text-sm font-medium">{response.result.title}</p>
                <p className="mt-1 text-sm text-muted-foreground">{response.result.summary}</p>
              </div>
              <div className="flex items-center gap-2">
                <Select value={frequency} onValueChange={setFrequency}>
                  <SelectTrigger size="sm" className="w-36" aria-label="How often to re-run"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="weekly">Re-run weekly</SelectItem>
                    <SelectItem value="daily">Re-run daily</SelectItem>
                    <SelectItem value="none">Don&apos;t re-run</SelectItem>
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" disabled={saving} onClick={save}>
                  <BookmarkPlus className="size-4" aria-hidden />
                  {saving ? "Saving…" : "Save insight"}
                </Button>
              </div>
            </div>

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

            <InsightDetails result={response.result} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
