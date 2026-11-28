"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Updates one URL search param (and resets paging), so filtering runs on the server. */
function useParamSetter() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [, startTransition] = useTransition();

  return (name: string, value: string) => {
    const params = new URLSearchParams(searchParams);
    if (value) params.set(name, value);
    else params.delete(name);
    params.delete("page");
    startTransition(() => router.replace(`${pathname}?${params.toString()}`, { scroll: false }));
  };
}

/** Debounced text search bound to a URL param. */
export function SearchFilter({ param = "q", placeholder }: { param?: string; placeholder: string }) {
  const searchParams = useSearchParams();
  const setParam = useParamSetter();
  const current = searchParams.get(param) ?? "";
  const [value, setValue] = useState(current);

  useEffect(() => {
    if (value === current) return;
    const timer = setTimeout(() => setParam(param, value.trim()), 300);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- re-run only when the typed value changes
  }, [value]);

  return (
    <div className="relative w-full sm:max-w-xs">
      <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
      <Input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        className="pl-8"
      />
    </div>
  );
}

const ALL = "__all__";

/** Dropdown filter bound to a URL param. */
export function SelectFilter({
  param,
  label,
  options,
  allLabel = "all",
}: {
  param: string;
  label: string;
  options: { value: string; label: string }[];
  /** Wording for the unfiltered choice, shown as "Label: allLabel". */
  allLabel?: string;
}) {
  const searchParams = useSearchParams();
  const setParam = useParamSetter();

  const current = searchParams.get(param);
  // The label is passed as children so the chosen value shows before the dropdown becomes interactive.
  const currentLabel = options.find((option) => option.value === current)?.label ?? `${label}: ${allLabel}`;

  return (
    <Select value={current ?? ALL} onValueChange={(value) => setParam(param, value === ALL ? "" : value)}>
      <SelectTrigger aria-label={label} className="w-full sm:w-44">
        <SelectValue>{currentLabel}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}: {allLabel}</SelectItem>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
