"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Play, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest } from "@/lib/api/client";

/** Run now, change frequency, or delete a saved insight. */
export function SavedInsightActions({ insightId, frequency, title }: { insightId: string; frequency: string; title: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const call = (path: string, method: "POST" | "PATCH" | "DELETE", body: unknown, success: string) =>
    startTransition(async () => {
      const result = await apiRequest(path, method, body);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    });

  return (
    <div className="flex items-center gap-2">
      <Select value={frequency} disabled={pending} onValueChange={(value) => call(`/api/insights/${insightId}`, "PATCH", { frequency: value }, "Schedule updated.")}>
        <SelectTrigger size="sm" className="w-28" aria-label="Re-run frequency"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="daily">Daily</SelectItem>
          <SelectItem value="weekly">Weekly</SelectItem>
          <SelectItem value="none">Manual</SelectItem>
        </SelectContent>
      </Select>
      <Button variant="outline" size="sm" disabled={pending} onClick={() => call(`/api/insights/${insightId}/run`, "POST", undefined, "Insight re-run with current data.")}>
        <Play className="size-3.5" aria-hidden />
        Run now
      </Button>
      <Button
        variant="ghost" size="icon" disabled={pending} aria-label={`Delete saved insight: ${title}`}
        onClick={() => { if (window.confirm("Delete this saved insight?")) call(`/api/insights/${insightId}`, "DELETE", undefined, "Insight deleted."); }}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}
