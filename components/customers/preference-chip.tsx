"use client";

import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export interface PreferenceChipData {
  id: string;
  label: string;
  excluded: boolean;
  quote: string | null;
  statedLabel: string;
  confidencePercent: number;
  sourceLabel: string;
  conversationId: string | null;
}

/** A stated preference. Clicking it shows the customer's own words that support it. */
export function PreferenceChip({ preference }: { preference: PreferenceChipData }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="rounded-full focus-visible:outline-2 focus-visible:outline-ring">
          <Badge
            variant="outline"
            className={cn("cursor-pointer hover:bg-muted", preference.excluded && "border-red-400/30 bg-red-400/10 text-red-700 dark:text-red-300")}
          >
            {preference.excluded ? `Not ${preference.label}` : preference.label}
          </Badge>
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-80 text-sm">
        <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Source evidence</p>
        {preference.quote ? (
          <blockquote className="mt-2 border-l-2 pl-3 italic">“{preference.quote}”</blockquote>
        ) : (
          <p className="mt-2 text-muted-foreground">Entered manually, with no quote on record.</p>
        )}
        <p className="mt-3 text-xs text-muted-foreground">
          {preference.statedLabel} · {preference.sourceLabel} · {preference.confidencePercent}% confidence
        </p>
        {preference.conversationId && (
          <a href={`#conversation-${preference.conversationId}`} className="mt-2 inline-block text-xs font-medium underline">
            View the conversation
          </a>
        )}
      </PopoverContent>
    </Popover>
  );
}
