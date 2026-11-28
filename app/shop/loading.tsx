export default function ShopLoading() {
  return (
    <main className="min-h-screen animate-pulse bg-background">
      <div className="h-16 border-b" />
      <div className="mx-auto max-w-7xl px-5 py-16 sm:px-8">
        <div className="h-4 w-48 rounded bg-muted" />
        <div className="mt-5 h-16 max-w-2xl rounded bg-muted" />
        <div className="mt-4 h-5 max-w-xl rounded bg-muted" />
        <div className="mt-12 grid gap-8 lg:grid-cols-[0.82fr_1.45fr]">
          <div className="h-[34rem] rounded-2xl bg-muted" />
          <div className="h-[34rem] rounded-2xl bg-muted" />
        </div>
      </div>
    </main>
  );
}
