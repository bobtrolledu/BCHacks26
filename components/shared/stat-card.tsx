import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

/** A single headline number with a label and optional context line. With `href`, the whole card links to where that number is dealt with. */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  href,
  action,
}: {
  label: string;
  value: string | number;
  hint?: string;
  icon?: LucideIcon;
  href?: string;
  action?: string;
}) {
  const card = (
    <Card className={href ? "h-full transition-colors group-hover:border-primary/60" : "h-full"}>
      <CardContent className="flex h-full flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-muted-foreground">{label}</p>
          {Icon && <Icon className="size-4 text-primary" aria-hidden />}
        </div>
        <p className="font-heading text-4xl font-medium tabular-nums">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        {href && action && (
          <p className="mt-auto flex items-center gap-1 pt-3 text-xs font-medium text-primary">
            {action} <ArrowRight className="size-3" aria-hidden />
          </p>
        )}
      </CardContent>
    </Card>
  );
  if (!href) return card;
  return (
    <Link href={href} className="group rounded-xl focus-visible:outline-2 focus-visible:outline-ring">
      {card}
    </Link>
  );
}
