import type { ReactNode } from "react";
import { Car } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A vehicle's listing photo, or a plain tile when there is none. A plain <img>
 * is used because the photo loads straight from the listing's own site and is
 * never copied or re-served by this app. `children` are overlaid (badges).
 */
export function VehiclePhoto({ imageUrl, alt, className, children }: { imageUrl: string | null; alt: string; className?: string; children?: ReactNode }) {
  return (
    <div className={cn("relative aspect-[4/3] bg-muted", className)}>
      {imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={imageUrl} alt={alt} loading="lazy" className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-muted-foreground"><Car className="size-10" aria-hidden /></div>
      )}
      {children}
    </div>
  );
}
