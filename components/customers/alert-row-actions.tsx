"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { apiRequest } from "@/lib/api/client";

/** Enable/disable switch and delete button for one alert. */
export function AlertRowActions({ alertId, isActive, customerName }: { alertId: string; isActive: boolean; customerName: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function run(method: "PATCH" | "DELETE", body: unknown, success: string) {
    startTransition(async () => {
      const result = await apiRequest(`/api/alerts/${alertId}`, method, body);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    });
  }

  return (
    <div className="flex items-center justify-end gap-2">
      <Switch
        checked={isActive}
        disabled={pending}
        aria-label={`Alert for ${customerName} is ${isActive ? "on" : "off"}`}
        onCheckedChange={(checked) => run("PATCH", { isActive: checked }, checked ? "Alert turned on." : "Alert paused.")}
      />
      <Button
        variant="ghost"
        size="icon"
        disabled={pending}
        aria-label={`Delete alert for ${customerName}`}
        onClick={() => {
          if (window.confirm(`Delete this alert for ${customerName}?`)) run("DELETE", undefined, "Alert deleted.");
        }}
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  );
}
