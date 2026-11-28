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
import { Textarea } from "@/components/ui/textarea";
import { apiRequest } from "@/lib/api/client";
import { BODY_TYPES, DRIVETRAINS, FUEL_TYPES } from "@/lib/matching/normalize";

const TEXT_FIELDS = [
  { name: "year", label: "Year", type: "number", required: true },
  { name: "make", label: "Make", type: "text", required: true },
  { name: "model", label: "Model", type: "text", required: true },
  { name: "trim", label: "Trim", type: "text", required: false },
  { name: "price", label: "Price ($)", type: "number", required: true },
  { name: "mileage", label: "Mileage (km)", type: "number", required: true },
  { name: "engine", label: "Engine", type: "text", required: false },
  { name: "transmission", label: "Transmission", type: "text", required: false },
  { name: "exterior_color", label: "Colour", type: "text", required: false },
  { name: "stock_number", label: "Stock number", type: "text", required: false },
] as const;

const SELECT_FIELDS = [
  { name: "body_type", label: "Body type", options: BODY_TYPES },
  { name: "drivetrain", label: "Drivetrain", options: DRIVETRAINS },
  { name: "fuel_type", label: "Fuel", options: FUEL_TYPES },
] as const;

/** Form for adding one vehicle to inventory. */
export function AddVehicleDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [selects, setSelects] = useState<Record<string, string>>({});

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = { ...Object.fromEntries(form.entries()), ...selects };
    startTransition(async () => {
      const result = await apiRequest("/api/vehicles", "POST", payload);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Vehicle added to inventory.");
      setOpen(false);
      setSelects({});
      router.refresh();
    });
  }

  const selectsComplete = SELECT_FIELDS.every((field) => selects[field.name]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Plus className="size-4" aria-hidden />
          Add vehicle
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Add a vehicle</DialogTitle>
            <DialogDescription>Customers who match the new vehicle are found automatically.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-3">
            {TEXT_FIELDS.map((field) => (
              <div key={field.name} className="flex flex-col gap-2">
                <Label htmlFor={`vehicle-${field.name}`}>{field.label}</Label>
                <Input id={`vehicle-${field.name}`} name={field.name} type={field.type} required={field.required} min={field.type === "number" ? 0 : undefined} />
              </div>
            ))}
            {SELECT_FIELDS.map((field) => (
              <div key={field.name} className="flex flex-col gap-2">
                <Label htmlFor={`vehicle-${field.name}`}>{field.label}</Label>
                <Select value={selects[field.name] ?? ""} onValueChange={(value) => setSelects((current) => ({ ...current, [field.name]: value }))}>
                  <SelectTrigger id={`vehicle-${field.name}`} className="w-full"><SelectValue placeholder="Choose" /></SelectTrigger>
                  <SelectContent>
                    {field.options.map((option) => (
                      <SelectItem key={option} value={option}>{option === "suv" ? "SUV" : option.charAt(0).toUpperCase() + option.slice(1)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="vehicle-features">Features (separate with semicolons)</Label>
            <Input id="vehicle-features" name="features" placeholder="adaptive cruise control; heated seats; sunroof" />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="vehicle-description">Description</Label>
            <Textarea id="vehicle-description" name="description" rows={3} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending || !selectsComplete}>{pending ? "Adding…" : "Add vehicle"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
