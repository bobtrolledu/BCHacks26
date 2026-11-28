import { Quote } from "lucide-react";

/** A verbatim excerpt from a customer conversation, shown as supporting evidence. */
export function EvidenceQuote({ excerpt, source }: { excerpt: string; source?: string }) {
  return (
    <figure className="rounded-md border-l-2 border-primary/70 bg-muted/50 px-3 py-2">
      <blockquote className="flex gap-2 text-sm">
        <Quote className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span>{excerpt}</span>
      </blockquote>
      {source && <figcaption className="mt-1 pl-5 text-xs text-muted-foreground">{source}</figcaption>}
    </figure>
  );
}
