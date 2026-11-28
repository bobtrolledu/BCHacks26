"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api/client";

/** Lets dealership managers opt available inventory into the public marketplace. */
export function MarketplacePublishToggle({
  vehicleId,
  published,
  available,
}: {
  vehicleId: string;
  published: boolean;
  available: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending || (!published && !available)}
      aria-pressed={published}
      onClick={() => startTransition(async () => {
        const result = await apiRequest<{ published: boolean }>("/api/marketplace/listings", "PUT", {
          vehicleId,
          published: !published,
        });
        if (!result.ok) {
          toast.error(result.error);
          return;
        }
        toast.success(result.data.published ? "Vehicle is now public." : "Vehicle removed from the marketplace.");
        router.refresh();
      })}
      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${
        published
          ? "border-primary/40 bg-primary/10 text-primary hover:bg-primary/15"
          : "border-border bg-background text-muted-foreground hover:bg-muted"
      }`}
    >
      {pending ? "Updating…" : published ? "Published" : "Publish"}
    </button>
  );
}
