"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, CarFront, Check, LoaderCircle, MapPin, Search, ShieldCheck, Sparkles } from "lucide-react";
import { guestProfileSchema, type GuestProfile } from "@/lib/marketplace/profile";
import type { Database } from "@/types/database";

type VehicleMatch = Database["public"]["Functions"]["search_marketplace_vehicles"]["Returns"][number];

const EMPTY_PROFILE: GuestProfile = {
  name: "",
  needs: "",
  maxPrice: null,
  bodyType: null,
  drivetrain: null,
};

const money = (amount: number) => new Intl.NumberFormat("en-CA", {
  style: "currency",
  currency: "CAD",
  maximumFractionDigits: 0,
}).format(amount);

function responseError(payload: unknown): string {
  return typeof payload === "object" && payload !== null && "error" in payload && typeof payload.error === "string"
    ? payload.error
    : "Something went wrong. Please try again.";
}

/** Lets a visitor save a private browser profile and find opt-in inventory across dealerships. */
export function ShopExperience() {
  const [draft, setDraft] = useState<GuestProfile>(EMPTY_PROFILE);
  const [hasProfile, setHasProfile] = useState(false);
  const [vehicles, setVehicles] = useState<VehicleMatch[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const findMatches = useCallback(async () => {
    setSearching(true);
    setError(null);
    try {
      const response = await fetch("/api/marketplace/search", { method: "POST" });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(responseError(payload));
      const result = payload as { vehicles: VehicleMatch[] };
      setVehicles(result.vehicles);
      setSearched(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not search vehicles.");
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetch("/api/marketplace/profile")
      .then(async (response) => {
        const payload = await response.json() as { profile: GuestProfile | null; error?: string };
        if (!response.ok) throw new Error(payload.error ?? "Could not load your saved profile.");
        if (!active || !payload.profile) return;
        const parsed = guestProfileSchema.safeParse(payload.profile);
        if (!parsed.success) throw new Error("Your saved profile needs to be updated.");
        setDraft(parsed.data);
        setHasProfile(true);
        await findMatches();
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load your saved profile.");
      })
      .finally(() => {
        if (active) setLoadingProfile(false);
      });
    return () => { active = false; };
  }, [findMatches]);

  async function saveAndSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = guestProfileSchema.safeParse(draft);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your profile details.");
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const saved = await fetch("/api/marketplace/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const savePayload: unknown = await saved.json();
      if (!saved.ok) throw new Error(responseError(savePayload));
      setHasProfile(true);
      await findMatches();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your profile.");
      setSearching(false);
    }
  }

  async function forgetProfile() {
    if (!window.confirm("Delete your saved shopper profile from this browser?")) return;
    setSearching(true);
    setError(null);
    try {
      const response = await fetch("/api/marketplace/profile", { method: "DELETE" });
      const payload: unknown = await response.json();
      if (!response.ok) throw new Error(responseError(payload));
      setDraft(EMPTY_PROFILE);
      setHasProfile(false);
      setVehicles([]);
      setSearched(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete your profile.");
    } finally {
      setSearching(false);
    }
  }

  function update<K extends keyof GuestProfile>(key: K, value: GuestProfile[K]) {
    setDraft((current) => ({ ...current, [key]: value }));
  }

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b border-border/70">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
          <Link href="/shop" className="flex items-center gap-2 text-sm font-semibold tracking-[0.18em]">
            <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground"><CarFront className="size-5" /></span>
            DEADSTOCK <span className="font-normal tracking-normal text-muted-foreground">· Shopper</span>
          </Link>
          <div className="hidden items-center gap-2 text-xs text-muted-foreground sm:flex">
            <ShieldCheck className="size-4 text-primary" /> No account or sign-in required
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden border-b border-border/70">
        <div className="pointer-events-none absolute -right-32 -top-36 size-[32rem] rounded-full bg-primary/10 blur-3xl" />
        <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
          <p className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-[0.22em] text-primary uppercase">
            <Sparkles className="size-4" /> Your next car, thoughtfully found
          </p>
          <h1 className="max-w-3xl font-heading text-4xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
            Tell us what matters.<br /><span className="text-muted-foreground">We’ll find the fit.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
            Describe the vehicle you need and explore relevant, available inventory from participating dealerships in one place.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(300px,0.82fr)_1.45fr] lg:gap-10 lg:py-12">
        <aside>
          <div className="mb-5">
            <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">Shopper profile</p>
            <h2 className="mt-2 font-heading text-2xl font-semibold">What are you looking for?</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Your profile is securely linked to this browser. You can come back and refine it any time.
            </p>
          </div>
          <form onSubmit={saveAndSearch} className="space-y-4 rounded-2xl border border-border/80 bg-card p-5 shadow-sm sm:p-6">
            <label className="block space-y-1.5 text-sm font-medium">
              First name
              <input
                required minLength={2} maxLength={60} value={draft.name}
                onChange={(event) => update("name", event.target.value)}
                placeholder="What should we call you?"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Describe what you need
              <textarea
                required minLength={10} maxLength={600} rows={5} value={draft.needs}
                onChange={(event) => update("needs", event.target.value)}
                placeholder="e.g. A safe, comfortable SUV for two kids and weekend ski trips. Good in snow, enough cargo room, and not too large to park."
                className="w-full resize-y rounded-lg border border-input bg-background px-3 py-2.5 text-sm leading-6 font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <label className="block space-y-1.5 text-sm font-medium">
                Maximum budget
                <div className="relative">
                  <span className="absolute top-2.5 left-3 text-sm text-muted-foreground">$</span>
                  <input
                    type="number" min={1000} max={500000} step={1000}
                    value={draft.maxPrice ?? ""}
                    onChange={(event) => update("maxPrice", event.target.value ? Number(event.target.value) : null)}
                    placeholder="Any budget"
                    className="h-10 w-full rounded-lg border border-input bg-background pr-3 pl-7 text-sm font-normal outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                Body style
                <select
                  value={draft.bodyType ?? ""}
                  onChange={(event) => update("bodyType", (event.target.value || null) as GuestProfile["bodyType"])}
                  className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                >
                  <option value="">Open to options</option>
                  {["sedan", "suv", "truck", "coupe", "convertible", "hatchback", "minivan", "wagon"].map((item) => (
                    <option key={item} value={item}>{item === "suv" ? "SUV" : item[0].toUpperCase() + item.slice(1)}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1.5 text-sm font-medium">
              Drivetrain
              <select
                value={draft.drivetrain ?? ""}
                onChange={(event) => update("drivetrain", (event.target.value || null) as GuestProfile["drivetrain"])}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                <option value="">No preference</option>
                <option value="AWD">AWD</option><option value="4WD">4WD</option>
                <option value="FWD">FWD</option><option value="RWD">RWD</option>
              </select>
            </label>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
            <button
              type="submit"
              disabled={searching || loadingProfile}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {searching ? <LoaderCircle className="size-4 animate-spin" /> : <Search className="size-4" />}
              {searching ? "Finding your matches…" : hasProfile ? "Update profile & matches" : "Save profile & find matches"}
              {!searching && <ArrowRight className="size-4" />}
            </button>
            {hasProfile && (
              <button
                type="button"
                disabled={searching}
                onClick={() => void forgetProfile()}
                className="w-full text-center text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline disabled:opacity-50"
              >
                Delete my saved profile
              </button>
            )}
            <p className="text-center text-xs text-muted-foreground">No password, email, or dealership account needed.</p>
          </form>
        </aside>

        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold tracking-[0.2em] text-primary uppercase">Across participating dealers</p>
              <h2 className="mt-2 font-heading text-2xl font-semibold">Your vehicle matches</h2>
            </div>
            {searched && <span className="text-sm text-muted-foreground">{vehicles.length} {vehicles.length === 1 ? "vehicle" : "vehicles"} found</span>}
          </div>
          {loadingProfile ? (
            <div className="flex min-h-64 items-center justify-center rounded-2xl border border-dashed text-sm text-muted-foreground">
              <LoaderCircle className="mr-2 size-4 animate-spin" /> Checking for your saved profile…
            </div>
          ) : !searched ? (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed px-8 text-center">
              <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Search className="size-5" /></span>
              <h3 className="font-medium">Your matches will show up here</h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Share a few details about your ideal vehicle. We’ll compare your needs with published inventory.</p>
            </div>
          ) : vehicles.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed px-8 text-center">
              <CarFront className="mb-3 size-8 text-muted-foreground" />
              <h3 className="font-medium">No close matches right now</h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Try widening your budget or updating your preferences. New listings may appear as dealerships publish inventory.</p>
            </div>
          ) : (
            <div className="grid gap-4 xl:grid-cols-2">
              {vehicles.map((vehicle) => (
                <article key={vehicle.id} className="overflow-hidden rounded-2xl border border-border/80 bg-card shadow-sm transition hover:border-primary/40 hover:shadow-md">
                  <div className="flex h-36 items-center justify-center bg-gradient-to-br from-muted to-muted/30">
                    <div className="flex size-16 items-center justify-center rounded-2xl border border-border/70 bg-background/80 text-primary shadow-sm">
                      <CarFront className="size-8" />
                    </div>
                  </div>
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h3 className="font-heading text-xl font-semibold">{vehicle.year} {vehicle.make} {vehicle.model}</h3>
                        {vehicle.trim && <p className="mt-0.5 text-sm text-muted-foreground">{vehicle.trim}</p>}
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-semibold tabular-nums">{money(vehicle.price)}</p>
                        <p className="mt-1 text-[11px] font-medium text-primary">{Math.round(vehicle.similarity * 100)}% semantic fit</p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      {[vehicle.body_type === "suv" ? "SUV" : vehicle.body_type, vehicle.drivetrain, vehicle.fuel_type, `${new Intl.NumberFormat("en-CA").format(vehicle.mileage)} km`].map((tag) => (
                        <span key={tag} className="rounded-full bg-muted px-2.5 py-1 text-xs capitalize text-muted-foreground">{tag}</span>
                      ))}
                    </div>
                    {vehicle.description && <p className="mt-4 line-clamp-3 text-sm leading-6 text-muted-foreground">{vehicle.description}</p>}
                    {vehicle.features.length > 0 && (
                      <p className="mt-3 flex items-start gap-2 text-xs leading-5 text-muted-foreground">
                        <Check className="mt-0.5 size-3.5 shrink-0 text-primary" /> {vehicle.features.slice(0, 4).join(" · ")}
                      </p>
                    )}
                    <div className="mt-5 flex items-center gap-2 border-t border-border/70 pt-4 text-sm">
                      <MapPin className="size-4 text-primary" />
                      <span className="font-medium">{vehicle.dealership_name}</span>
                      <span className="ml-auto text-[11px] text-muted-foreground">Availability may change</span>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
          <p className="mt-5 text-xs leading-5 text-muted-foreground">
            Matches use semantic relevance alongside your budget, body style, and drivetrain filters. Listings are provided by participating dealerships; please confirm availability and details directly with them.
          </p>
        </div>
      </section>
    </main>
  );
}
