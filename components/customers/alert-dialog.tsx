"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { apiRequest } from "@/lib/api/client";
import { BODY_TYPES, DRIVETRAINS } from "@/lib/matching/normalize";
import { cn } from "@/lib/utils";
import type { AlertInput } from "@/lib/validation/schemas";

export interface AlertCustomerOption {
  id: string;
  name: string;
  hasConsent: boolean;
}

const splitList = (value: string) => value.split(",").map((item) => item.trim()).filter(Boolean);
const toNumber = (value: string) => (value.trim() === "" ? null : Number(value));

function ToggleGroup<T extends string>({ label, options, selected, onChange }: {
  label: string; options: readonly T[]; selected: T[]; onChange: (next: T[]) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-medium">{label}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <button
              key={option}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(active ? selected.filter((item) => item !== option) : [...selected, option])}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
                active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {option === "suv" ? "SUV" : option.charAt(0).toUpperCase() + option.slice(1)}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Form for saving a vehicle alert against a customer. */
export function AlertDialog({ customers }: { customers: AlertCustomerOption[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [customerId, setCustomerId] = useState("");
  const [makes, setMakes] = useState("");
  const [models, setModels] = useState("");
  const [features, setFeatures] = useState("");
  const [bodyTypes, setBodyTypes] = useState<AlertInput["bodyTypes"]>([]);
  const [drivetrains, setDrivetrains] = useState<AlertInput["drivetrains"]>([]);
  const [budgetMin, setBudgetMin] = useState("");
  const [budgetMax, setBudgetMax] = useState("");
  const [mileageMax, setMileageMax] = useState("");
  const [frequency, setFrequency] = useState<AlertInput["frequency"]>("instant");
  const [notifyCustomer, setNotifyCustomer] = useState(false);

  const customer = customers.find((option) => option.id === customerId);
  const canNotifyCustomer = customer?.hasConsent ?? false;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await apiRequest("/api/alerts", "POST", {
        customerId,
        makes: splitList(makes),
        models: splitList(models),
        features: splitList(features),
        bodyTypes,
        drivetrains,
        budgetMin: toNumber(budgetMin),
        budgetMax: toNumber(budgetMax),
        mileageMax: toNumber(mileageMax),
        yearMin: null,
        frequency,
        notifyCustomer: notifyCustomer && canNotifyCustomer,
      } satisfies AlertInput);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Alert saved.");
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="size-4" aria-hidden />
          New alert
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>New customer alert</DialogTitle>
            <DialogDescription>
              When inventory matches, the customer&apos;s salesperson is notified. Leave a field empty if it doesn&apos;t matter.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-col gap-2">
            <Label htmlFor="alert-customer">Customer</Label>
            <Select value={customerId} onValueChange={(value) => { setCustomerId(value); setNotifyCustomer(false); }}>
              <SelectTrigger id="alert-customer" className="w-full"><SelectValue placeholder="Choose a customer" /></SelectTrigger>
              <SelectContent>
                {customers.map((option) => <SelectItem key={option.id} value={option.id}>{option.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="alert-makes">Makes</Label>
              <Input id="alert-makes" placeholder="BMW, Audi" value={makes} onChange={(event) => setMakes(event.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="alert-models">Models</Label>
              <Input id="alert-models" placeholder="M340i, S4" value={models} onChange={(event) => setModels(event.target.value)} />
            </div>
          </div>

          <ToggleGroup label="Body type" options={BODY_TYPES} selected={bodyTypes} onChange={setBodyTypes} />
          <ToggleGroup label="Drivetrain" options={DRIVETRAINS} selected={drivetrains} onChange={setDrivetrains} />

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="alert-budget-min">Budget from ($)</Label>
              <Input id="alert-budget-min" type="number" min={0} step={500} value={budgetMin} onChange={(event) => setBudgetMin(event.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="alert-budget-max">Budget up to ($)</Label>
              <Input id="alert-budget-max" type="number" min={0} step={500} value={budgetMax} onChange={(event) => setBudgetMax(event.target.value)} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="alert-mileage">Max mileage (km)</Label>
              <Input id="alert-mileage" type="number" min={0} step={1000} value={mileageMax} onChange={(event) => setMileageMax(event.target.value)} />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="alert-features">Desired features</Label>
            <Input id="alert-features" placeholder="adaptive cruise control, heated seats" value={features} onChange={(event) => setFeatures(event.target.value)} />
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="alert-frequency">Alert frequency</Label>
            <Select value={frequency} onValueChange={(value) => setFrequency(value as AlertInput["frequency"])}>
              <SelectTrigger id="alert-frequency" className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="instant">As soon as a vehicle matches</SelectItem>
                <SelectItem value="daily">Daily summary</SelectItem>
                <SelectItem value="weekly">Weekly summary</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-start justify-between gap-4 rounded-md border p-3">
            <div>
              <Label htmlFor="alert-notify-customer">Also notify the customer directly</Label>
              <p className="mt-1 text-xs text-muted-foreground">
                {canNotifyCustomer
                  ? "This customer has consented to direct contact. A salesperson still approves every message."
                  : "Only available when the customer's consent to direct contact is on record."}
              </p>
            </div>
            <Switch id="alert-notify-customer" checked={notifyCustomer && canNotifyCustomer} disabled={!canNotifyCustomer} onCheckedChange={setNotifyCustomer} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending || !customerId}>{pending ? "Saving…" : "Save alert"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
