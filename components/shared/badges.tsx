import { Badge } from "@/components/ui/badge";
import { humanize } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONES = {
  green: "border-emerald-400/30 bg-emerald-400/10 text-emerald-700 dark:text-emerald-300",
  amber: "border-amber-400/30 bg-amber-400/10 text-amber-700 dark:text-amber-300",
  red: "border-red-400/30 bg-red-400/10 text-red-700 dark:text-red-300",
  blue: "border-blue-400/30 bg-blue-400/10 text-blue-700 dark:text-blue-300",
  gray: "border-border bg-muted text-muted-foreground",
} as const;

type Tone = keyof typeof TONES;

const STATUS_TONES: Record<string, Tone> = {
  // customer status
  active: "green", dormant: "amber", purchased: "blue", lost: "gray",
  // lead status
  new: "blue", interested: "green", follow_up_required: "amber", in_talks: "green", re_engaged: "green", converted: "blue",
  // opportunity status
  contacted: "blue", dismissed: "gray", won: "green",
  // intent
  high: "red", medium: "amber", low: "gray",
  // vehicles, tasks, runs
  available: "green", pending: "amber", sold: "gray", open: "amber", done: "green",
  success: "green", skipped: "gray", failed: "red",
};

/** Coloured badge for any status-like enum value (customer, lead, opportunity, intent, vehicle, run). */
export function StatusBadge({ value, label }: { value: string | null | undefined; label?: string }) {
  if (!value) return <span className="text-muted-foreground">—</span>;
  return (
    <Badge variant="outline" className={cn("font-medium", TONES[STATUS_TONES[value] ?? "gray"])}>
      {label ?? humanize(value)}
    </Badge>
  );
}

const TIER = {
  strong: { label: "Strong match", tone: "green" },
  good: { label: "Good match", tone: "amber" },
  weak: { label: "Possible match", tone: "gray" },
} as const satisfies Record<string, { label: string; tone: Tone }>;

/** How well a vehicle fits, in words. Raw scores are not shown to managers; they appear only in the match breakdown. */
export function TierBadge({ tier }: { tier: keyof typeof TIER }) {
  return <Badge variant="outline" className={cn("font-medium", TONES[TIER[tier].tone])}>{TIER[tier].label}</Badge>;
}

/** The tier for a fit score out of 100: 80+ strong, 65–79 good, below that possible. */
export function ScoreBadge({ score }: { score: number }) {
  return <TierBadge tier={score >= 80 ? "strong" : score >= 65 ? "good" : "weak"} />;
}
