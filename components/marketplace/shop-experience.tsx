"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowRight, CarFront, LoaderCircle, MapPin, Search, Sparkles, UserPlus } from "lucide-react";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { apiRequest } from "@/lib/api/client";
import { formatMoney, formatNumber } from "@/lib/format";
import { EMPTY_SHOPPER_PROFILE, SHOPPER_DRAFT_KEY, shopperProfileSchema, type ShopperProfile } from "@/lib/marketplace/profile";
import type { ShopRecommendations } from "@/lib/marketplace/recommend";
import { BODY_TYPES, DRIVETRAINS } from "@/lib/matching/normalize";
import { BODY_TYPE_LABELS } from "@/lib/portal/preferences-form";

const EXAMPLE_PROFILE: ShopperProfile = {
  needs: "A sporty AWD sedan with real performance for my highway commute. I like Mercedes-AMG and BMW.",
  maxPrice: 100000, bodyType: "sedan", drivetrain: "AWD",
};

const FIELD = "w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

/** Keeps the unsaved profile for the sign-up flow, which turns it into the new customer's saved profile. */
function rememberDraft(profile: ShopperProfile) {
  try {
    sessionStorage.setItem(SHOPPER_DRAFT_KEY, JSON.stringify(profile));
  } catch {
    // Storage can be blocked; the customer then fills in the short form again after signing up.
  }
}

/**
 * The public front door for car buyers: describe what you need and see matching
 * vehicles from the live inventory, with no account. Saving the profile, or
 * asking to be contacted, needs a customer account.
 */
export function ShopExperience() {
  const [draft, setDraft] = useState<ShopperProfile>(EMPTY_SHOPPER_PROFILE);
  const [result, setResult] = useState<ShopRecommendations | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const update = <K extends keyof ShopperProfile>(key: K, value: ShopperProfile[K]) => setDraft((current) => ({ ...current, [key]: value }));

  async function search(profile: ShopperProfile) {
    const parsed = shopperProfileSchema.safeParse(profile);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check what you entered.");
      return;
    }
    setSearching(true);
    setError(null);
    const response = await apiRequest<ShopRecommendations>("/api/marketplace/search", "POST", parsed.data);
    setSearching(false);
    if (!response.ok) {
      setError(response.error);
      return;
    }
    rememberDraft(parsed.data);
    setResult(response.data);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void search(draft);
  }

  function tryExample() {
    setDraft(EXAMPLE_PROFILE);
    void search(EXAMPLE_PROFILE);
  }

  return (
    <main className="min-h-screen bg-background">
      <header className="border-b">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link href="/shop" className="font-heading text-lg font-semibold uppercase tracking-[0.3em]">Deadstock</Link>
          <div className="flex items-center gap-2 text-sm">
            <ThemeToggle />
            <Link href="/login" className="rounded-md px-3 py-2 font-medium text-muted-foreground hover:text-foreground">Sign in</Link>
            <Link href="/signup" className="rounded-md bg-primary px-3 py-2 font-medium text-primary-foreground hover:opacity-90">Create account</Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden border-b">
        <div className="pointer-events-none absolute -right-32 -top-36 size-[32rem] rounded-full bg-primary/10 blur-3xl" />
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 sm:py-16">
          <p className="mb-4 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-primary">
            <Sparkles className="size-4" aria-hidden /> Your next car, thoughtfully found
          </p>
          <h1 className="max-w-3xl font-heading text-4xl font-semibold uppercase leading-[1.05] tracking-wide sm:text-6xl">
            Tell us what matters.<br /><span className="text-muted-foreground">We&apos;ll find the fit.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground sm:text-lg">
            Describe the vehicle you need and see what is in stock right now. No account needed to look.
          </p>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[minmax(300px,0.8fr)_1.5fr] lg:gap-10 lg:py-12">
        <aside>
          <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-card p-5 shadow-sm sm:p-6">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-heading text-xl font-medium">What are you looking for?</h2>
              <button type="button" onClick={tryExample} disabled={searching} className="text-xs font-medium text-primary underline-offset-4 hover:underline disabled:opacity-50">
                Try an example
              </button>
            </div>
            <label className="block space-y-1.5 text-sm font-medium">
              Describe what you need
              <textarea
                required minLength={10} maxLength={600} rows={5} value={draft.needs}
                onChange={(event) => update("needs", event.target.value)}
                placeholder="For example: a convertible for summer weekends, ideally a Porsche, under $60,000."
                className={`${FIELD} resize-y py-2.5 font-normal leading-6`}
              />
            </label>
            <label className="block space-y-1.5 text-sm font-medium">
              Most you want to spend
              <input
                type="number" inputMode="numeric" min={1000} max={1000000} step={1000} value={draft.maxPrice ?? ""}
                onChange={(event) => update("maxPrice", event.target.value ? Number(event.target.value) : null)}
                placeholder="Any budget" className={`${FIELD} h-10 font-normal`}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <label className="block space-y-1.5 text-sm font-medium">
                Body style
                <select value={draft.bodyType ?? ""} onChange={(event) => update("bodyType", (event.target.value || null) as ShopperProfile["bodyType"])} className={`${FIELD} h-10 font-normal`}>
                  <option value="">Open to options</option>
                  {BODY_TYPES.map((type) => <option key={type} value={type}>{BODY_TYPE_LABELS[type]}</option>)}
                </select>
              </label>
              <label className="block space-y-1.5 text-sm font-medium">
                Drivetrain
                <select value={draft.drivetrain ?? ""} onChange={(event) => update("drivetrain", (event.target.value || null) as ShopperProfile["drivetrain"])} className={`${FIELD} h-10 font-normal`}>
                  <option value="">No preference</option>
                  {DRIVETRAINS.map((drivetrain) => <option key={drivetrain} value={drivetrain}>{drivetrain}</option>)}
                </select>
              </label>
            </div>
            {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p>}
            <button
              type="submit" disabled={searching}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {searching ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Search className="size-4" aria-hidden />}
              {searching ? "Finding your matches…" : "Find my matches"}
              {!searching && <ArrowRight className="size-4" aria-hidden />}
            </button>
          </form>

          {result && (
            <div className="mt-4 rounded-2xl border border-primary/40 bg-primary/5 p-5">
              <h2 className="flex items-center gap-2 font-heading text-lg font-medium"><UserPlus className="size-4 text-primary" aria-hidden /> Want to keep this?</h2>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">
                Create a free account to save this profile, see new matches as cars arrive, and ask the dealership to contact you. What you entered comes with you.
              </p>
              <Link href="/signup" className="mt-3 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:opacity-90">
                Create an account to save <ArrowRight className="size-4" aria-hidden />
              </Link>
            </div>
          )}
        </aside>

        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-heading text-2xl font-medium uppercase tracking-wide text-primary">Your matches</h2>
            {result && <span className="text-sm text-muted-foreground">{result.vehicles.length} {result.vehicles.length === 1 ? "vehicle" : "vehicles"} found</span>}
          </div>

          {!result ? (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed px-8 text-center">
              <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary"><Search className="size-5" aria-hidden /></span>
              <h3 className="font-medium">Your matches will show up here</h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Share a few details about your ideal vehicle and we will compare them with what is in stock.</p>
            </div>
          ) : result.vehicles.length === 0 ? (
            <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed px-8 text-center">
              <CarFront className="mb-3 size-8 text-muted-foreground" aria-hidden />
              <h3 className="font-medium">No close matches right now</h3>
              <p className="mt-2 max-w-sm text-sm leading-6 text-muted-foreground">Try widening your budget, or name a body style or brand. Create an account and matching cars will appear as they arrive.</p>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {result.vehicles.map((vehicle) => (
                <article key={vehicle.id} className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm">
                  <div className="relative aspect-[4/3] bg-muted">
                    {vehicle.imageUrl ? (
                      // A plain <img>: the photo loads straight from the listing's own site and is never copied or re-served by this app.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={vehicle.imageUrl} alt={`${vehicle.title}${vehicle.trim ? ` ${vehicle.trim}` : ""}`} loading="lazy" className="size-full object-cover" />
                    ) : (
                      <div className="flex size-full items-center justify-center text-muted-foreground"><CarFront className="size-10" aria-hidden /></div>
                    )}
                    {vehicle.score !== null && (
                      <span className="absolute right-3 top-3 rounded-full bg-background/90 px-2.5 py-1 text-xs font-semibold tabular-nums">{vehicle.score} / 100 fit</span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col gap-3 p-5">
                    <div>
                      <h3 className="font-heading text-lg font-medium leading-snug">{vehicle.title}</h3>
                      {vehicle.trim && <p className="text-sm text-muted-foreground">{vehicle.trim}</p>}
                    </div>
                    <p className="font-heading text-2xl font-medium tabular-nums text-primary">{formatMoney(vehicle.price)}</p>
                    <p className="text-sm text-muted-foreground">
                      {BODY_TYPE_LABELS[vehicle.bodyType as keyof typeof BODY_TYPE_LABELS] ?? vehicle.bodyType} · {vehicle.drivetrain} · {formatNumber(vehicle.mileage)} km
                    </p>
                    <ul className="list-disc space-y-1 pl-5 text-sm">
                      {vehicle.reasons.map((reason) => <li key={reason}>{reason}</li>)}
                    </ul>
                    <p className="mt-auto flex items-center gap-2 border-t pt-3 text-sm">
                      <MapPin className="size-4 text-primary" aria-hidden />
                      <span className="font-medium">{vehicle.dealershipName}</span>
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}

          <p className="mt-5 text-xs leading-5 text-muted-foreground">
            {result?.usedSemantic
              ? "Matches combine what you stated with how closely each vehicle's description fits your words. "
              : "Matches are scored on what you stated: type, brand, model, drivetrain, fuel and budget. "}
            Please confirm availability and details with the dealership.
          </p>
        </div>
      </section>
    </main>
  );
}
