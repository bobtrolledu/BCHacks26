import { SearchFilter, SelectFilter } from "@/components/shared/url-filters";

/** The match filters shared by Insights and the Match map; each one is a URL parameter read by matchFiltersSchema. */
export function MatchFilters() {
  return (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
      <div className="col-span-2 sm:contents"><SearchFilter param="customer" placeholder="Search customers" /></div>
      <div className="col-span-2 sm:contents"><SearchFilter param="vehicle" placeholder="Search vehicles" /></div>
      <SelectFilter param="focus" label="Focus" allLabel="everything" options={[
        { value: "aging", label: "Aging stock (60+ days)" }, { value: "ready", label: "Ready to buy, not contacted" },
      ]} />
      <SelectFilter param="show" label="Show" allLabel="all matches" options={[
        { value: "new", label: "Not acted on yet" }, { value: "open", label: "Open opportunities" },
      ]} />
      <SelectFilter param="relevance" label="Fit" allLabel="good or better" options={[{ value: "strong", label: "Strong matches only" }]} />
      <SelectFilter param="budget" label="Budget" allLabel="any" options={[{ value: "within", label: "Within their budget" }]} />
    </div>
  );
}
