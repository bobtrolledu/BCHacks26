"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Play } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { apiRequest } from "@/lib/api/client";

export interface AutomationSetting {
  key: "minScore" | "dormantDays";
  label: string;
  value: number;
  min: number;
  max: number;
}

/** Enable switch, threshold field and "Run now" button for one automation. */
export function AutomationControls({ automationId, name, isEnabled, setting }: {
  automationId: string; name: string; isEnabled: boolean; setting: AutomationSetting | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [value, setValue] = useState(setting ? String(setting.value) : "");

  const update = (body: Record<string, unknown>, success: string) =>
    startTransition(async () => {
      const result = await apiRequest(`/api/automations/${automationId}`, "PATCH", body);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(success);
      router.refresh();
    });

  function runNow() {
    startTransition(async () => {
      const result = await apiRequest<{ status: string; itemsCreated: number; details: Record<string, string | number> }>(
        `/api/automations/${automationId}/run`, "POST",
      );
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const { status, itemsCreated, details } = result.data;
      if (status === "failed") toast.error(`${name} failed: ${details.error ?? "unknown error"}`);
      else if (status === "skipped") toast.info(`${name} is turned off, so nothing ran.`);
      else toast.success(itemsCreated === 0 ? `${name} ran. Nothing new to create.` : `${name} ran and created ${itemsCreated} ${itemsCreated === 1 ? "item" : "items"}.`);
      router.refresh();
    });
  }

  const numeric = Number(value);
  const settingValid = setting !== null && Number.isInteger(numeric) && numeric >= setting.min && numeric <= setting.max;

  return (
    <div className="flex flex-col gap-3">
      {setting && (
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => { event.preventDefault(); if (settingValid) update({ [setting.key]: numeric }, "Setting saved."); }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`setting-${automationId}`} className="text-xs">{setting.label}</Label>
            <Input id={`setting-${automationId}`} type="number" min={setting.min} max={setting.max} value={value} onChange={(event) => setValue(event.target.value)} className="h-8 w-24" />
          </div>
          <Button type="submit" variant="outline" size="sm" disabled={pending || !settingValid || numeric === setting.value}>Save</Button>
        </form>
      )}
      <div className="flex items-center justify-between gap-3 border-t pt-3">
        <div className="flex items-center gap-2">
          <Switch
            id={`enabled-${automationId}`} checked={isEnabled} disabled={pending}
            onCheckedChange={(checked) => update({ isEnabled: checked }, checked ? `${name} turned on.` : `${name} turned off.`)}
          />
          <Label htmlFor={`enabled-${automationId}`} className="text-sm">{isEnabled ? "On" : "Off"}</Label>
        </div>
        <Button size="sm" variant="outline" disabled={pending} onClick={runNow}>
          <Play className="size-3.5" aria-hidden />
          {pending ? "Working…" : "Run now"}
        </Button>
      </div>
    </div>
  );
}
