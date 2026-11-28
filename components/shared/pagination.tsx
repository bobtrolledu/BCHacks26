import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Previous/next links that preserve the current filters. */
export function Pagination({
  page,
  pageSize,
  total,
  pathname,
  searchParams,
}: {
  page: number;
  pageSize: number;
  total: number;
  pathname: string;
  searchParams: Record<string, string | undefined>;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  if (total === 0) return null;

  const hrefFor = (target: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(searchParams)) if (value && key !== "page") params.set(key, value);
    if (target > 1) params.set("page", String(target));
    const query = params.toString();
    return query ? `${pathname}?${query}` : pathname;
  };

  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
      <p>
        Showing {first}–{last} of {total}
      </p>
      {pageCount > 1 && (
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild={page > 1} disabled={page <= 1}>
            {page > 1 ? <Link href={hrefFor(page - 1)}>Previous</Link> : <span>Previous</span>}
          </Button>
          <Button variant="outline" size="sm" asChild={page < pageCount} disabled={page >= pageCount}>
            {page < pageCount ? <Link href={hrefFor(page + 1)}>Next</Link> : <span>Next</span>}
          </Button>
        </div>
      )}
    </div>
  );
}
