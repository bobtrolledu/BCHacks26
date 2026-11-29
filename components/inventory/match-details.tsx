import { EvidenceQuote } from "@/components/shared/evidence-quote";
import type { MatchScore } from "@/lib/matching/score";

/** Reasons, cautions and supporting quotes for one match. Usable on server and client. */
export function MatchDetails({ result, sourceFor }: {
  result: Pick<MatchScore, "reasons" | "cautions" | "tier" | "intent" | "semanticUsed">;
  /** Optional caption for a quote, given its conversation id. */
  sourceFor?: (conversationId: string) => string | undefined;
}) {
  const evidence = [...new Map(
    result.reasons.filter((reason) => reason.excerpt && reason.conversationId).map((reason) => [reason.excerpt!, reason]),
  ).values()];

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">
        {result.tier === "strong" ? "Strong match" : result.tier === "good" ? "Good match" : "Possible match"}
        {" · "}Purchase readiness: {result.intent >= 80 ? "high" : result.intent >= 50 ? "medium" : "low"}
        {!result.semanticUsed && " · Matched on stated facts only"}
      </p>
      {result.reasons.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-sm">
          {result.reasons.map((reason) => <li key={reason.text}>{reason.text}</li>)}
        </ul>
      )}
      {result.cautions.length > 0 && (
        <ul className="list-disc space-y-1 rounded-md border border-amber-400/30 bg-amber-400/10 py-2 pl-7 pr-3 text-xs text-amber-700 dark:text-amber-300">
          {result.cautions.map((caution) => <li key={caution}>{caution}</li>)}
        </ul>
      )}
      {evidence.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">Supporting evidence</p>
          {evidence.map((reason) => (
            <EvidenceQuote key={reason.excerpt} excerpt={reason.excerpt!} source={sourceFor?.(reason.conversationId!)} />
          ))}
        </div>
      )}
    </div>
  );
}
