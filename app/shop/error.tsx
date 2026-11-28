"use client";

export default function ShopError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5">
      <div className="max-w-md text-center">
        <h1 className="font-heading text-2xl font-semibold">The marketplace could not load</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">Please try again. Your saved shopper profile remains private in this browser.</p>
        <button
          type="button"
          onClick={reset}
          className="mt-5 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
        >
          Try again
        </button>
      </div>
    </main>
  );
}
