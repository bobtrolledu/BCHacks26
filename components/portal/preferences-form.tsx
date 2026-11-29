"use client";

import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api/client";
import { SHOPPER_DRAFT_KEY, shopperProfileSchema, toPortalPreferences } from "@/lib/marketplace/profile";
import { BODY_TYPES, FUEL_TYPES } from "@/lib/matching/normalize";
import { BODY_TYPE_LABELS, FUEL_LABELS, TIMELINES, type PortalPreferences, type Timeline } from "@/lib/portal/preferences-form";
import { cn } from "@/lib/utils";

function Chips<T extends string>({ legend, options, selected, onToggle }: {
  legend: string; options: { value: T; label: string }[]; selected: T[]; onToggle: (value: T) => void;
}) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const active = selected.includes(option.value);
          return (
            <button
              key={option.value} type="button" aria-pressed={active} onClick={() => onToggle(option.value)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:border-primary/60",
              )}
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);

const noSubscription = () => () => {};

function readShopperDraft(): string | null {
  try {
    return sessionStorage.getItem(SHOPPER_DRAFT_KEY);
  } catch {
    return null;
  }
}

/**
 * The one form a customer fills in to say what they want. A visitor who
 * described their needs on the shop page before signing up finds that here,
 * ready to save; the draft is read after the page loads because it lives in the
 * browser, and the form restarts with it.
 */
export function PreferencesForm({ initial, makes }: { initial: PortalPreferences; makes: string[] }) {
  const stored = useSyncExternalStore(noSubscription, readShopperDraft, () => null);
  let draft: PortalPreferences | null = null;
  if (stored) {
    try {
      const parsed = shopperProfileSchema.safeParse(JSON.parse(stored));
      if (parsed.success) draft = toPortalPreferences(parsed.data);
    } catch {
      // Not a usable draft; show the saved answers.
    }
  }
  return draft
    ? <Form key="draft" initial={{ ...initial, ...draft }} makes={makes} broughtOver />
    : <Form key="saved" initial={initial} makes={makes} broughtOver={false} />;
}

/** Nothing is required; the customer answers what they know. */
function Form({ initial, makes, broughtOver }: { initial: PortalPreferences; makes: string[]; broughtOver: boolean }) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [pending, startTransition] = useTransition();
  const set = <K extends keyof PortalPreferences>(key: K, value: PortalPreferences[K]) => setForm((current) => ({ ...current, [key]: value }));

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await apiRequest("/api/portal/preferences", "POST", form);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      try {
        sessionStorage.removeItem(SHOPPER_DRAFT_KEY);
      } catch {
        // Storage can be blocked; the draft then just stays until the tab closes.
      }
      toast.success("Saved. Here is what fits.");
      router.push("/portal");
      router.refresh();
    });
  }

  return (
    <form onSubmit={save} className="flex max-w-2xl flex-col gap-7">
      {broughtOver && (
        <p className="rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
          We brought over what you told us while browsing. Check it, add anything you like, and save.
        </p>
      )}
      <Chips
        legend="What kind of vehicle?" selected={form.bodyTypes} onToggle={(value) => set("bodyTypes", toggle(form.bodyTypes, value))}
        options={BODY_TYPES.map((value) => ({ value, label: BODY_TYPE_LABELS[value] }))}
      />
      <div className="flex flex-col gap-2">
        <Label htmlFor="budget">Most you want to spend</Label>
        <Input
          id="budget" type="number" inputMode="numeric" min={1000} step={1000} placeholder="For example 80000" className="max-w-56"
          value={form.budgetMax ?? ""} onChange={(event) => set("budgetMax", event.target.value ? Number(event.target.value) : null)}
        />
      </div>
      <Chips
        legend="Any brands you like?" selected={form.makes} onToggle={(value) => set("makes", toggle(form.makes, value))}
        options={makes.map((value) => ({ value, label: value }))}
      />
      <Chips
        legend="Fuel" selected={form.fuelTypes} onToggle={(value) => set("fuelTypes", toggle(form.fuelTypes, value))}
        options={FUEL_TYPES.map((value) => ({ value, label: FUEL_LABELS[value] }))}
      />
      <div className="flex items-center gap-3">
        <Switch id="awd" checked={form.needsAwd} onCheckedChange={(checked) => set("needsAwd", checked)} />
        <Label htmlFor="awd">I need all-wheel drive</Label>
      </div>
      <Chips
        legend="When are you planning to buy?" selected={form.timeline ? [form.timeline] : []}
        onToggle={(value) => set("timeline", form.timeline === value ? null : value)}
        options={(Object.keys(TIMELINES) as Timeline[]).map((value) => ({ value, label: TIMELINES[value].label }))}
      />
      <div className="flex items-center gap-3">
        <Switch id="trade" checked={form.tradeIn} onCheckedChange={(checked) => set("tradeIn", checked)} />
        <Label htmlFor="trade">I have a vehicle to trade in</Label>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="notes">Anything else we should know?</Label>
        <Textarea id="notes" rows={3} maxLength={1000} value={form.notes} onChange={(event) => set("notes", event.target.value)} />
      </div>
      <div>
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save and see what fits"}</Button>
      </div>
    </form>
  );
}
