import { Badge } from "@/components/ui/badge";
import { humanize } from "@/lib/format";
import { cn } from "@/lib/utils";

const TONES = {
  green: "border-emerald-200 bg-emerald-50 text-emerald-700",
  amber: "border-amber-200 bg-amber-50 text-amber-700",
  red: "border-red-200 bg-red-50 text-red-700",
  blue: "border-blue-200 bg-blue-50 text-blue-700",
  gray: "border-zinc-200 bg-zinc-50 text-zinc-600",
} as const;

type Tone = keyof typeof TONES;

const STATUS_TONES: Record<string, Tone> = {
  // customer status
  active: "green", dormant: "amber", purchased: "blue", lost: "gray",
  // lead status
  new: "blue", interested: "green", follow_up_required: "amber", re_engaged: "green", converted: "blue",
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

/** Match score out of 100: 80+ is a strong match, 65–79 a good match. */
export function ScoreBadge({ score }: { score: number }) {
  const tone: Tone = score >= 80 ? "green" : score >= 65 ? "amber" : "gray";
  const label = score >= 80 ? "Strong match" : score >= 65 ? "Good match" : "Weak match";
  return (
    <Badge variant="outline" className={cn("gap-1.5 font-medium tabular-nums", TONES[tone])} title={label}>
      <span className="font-semibold">{score}</span>
      <span className="font-normal">/ 100</span>
    </Badge>
  );
}
