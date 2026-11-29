import { cleanText } from "./normalize";
import { READING_FIT, TRAIT_BANDS, VEHICLE_AGE_WORDS } from "./weights";

/**
 * Vehicle traits: a standard vocabulary derived from what the listing
 * actually records (engine, trim and transmission text, body type,
 * drivetrain, fuel, year, price, mileage). No AI is involved. A vague
 * question ("track car") is read as a choice of these traits, so every part
 * of the reading can be counted, checked against a car and explained.
 *
 * A facet the listing says nothing about is unknown, not "no": a 1967
 * Corvette whose engine reads "427 V8" has no fuel grade, and is never
 * marked down for lacking "premium fuel".
 */

/** The vehicle fields traits are read from. */
export interface TraitVehicle {
  year: number;
  model: string;
  trim: string | null;
  engine: string | null;
  bodyType: string;
  drivetrain: string;
  fuelType: string;
  transmission: string | null;
  price: number;
  mileage: number;
}

export type TraitFacet =
  | "aspiration" | "engine" | "fuel_grade" | "transmission" | "trim" | "body" | "drivetrain" | "era" | "price" | "mileage";

interface TraitDefinition {
  id: string;
  label: string;
  facet: TraitFacet;
  /** The listing words that show the trait, or null when the vehicle doesn't have it. */
  find: (vehicle: TraitVehicle, currentYear: number) => string | null;
}

const engineText = (vehicle: TraitVehicle) => (vehicle.engine ?? "").trim();
const trimText = (vehicle: TraitVehicle) => (vehicle.trim ?? "").trim();
/** The engine words when they match, so the trait can say where it came from. */
const inEngine = (pattern: RegExp) => (vehicle: TraitVehicle) => (pattern.test(engineText(vehicle)) ? engineText(vehicle) : null);
const inTrim = (pattern: RegExp) => (vehicle: TraitVehicle) => (pattern.test(` ${cleanText(trimText(vehicle))} `) ? trimText(vehicle) : null);
const money = (value: number) => `$${value.toLocaleString("en-US")}`;

const TURBO = /turbo/i;
const SUPERCHARGED = /supercharg/i;
/** Classic engines are often described by displacement in cubic inches or by family name. */
const V8 = /\bv-?8\b|\d{3}\s?ci\b|big block|small block|hemi|\b(283|302|327|350|383|396|400|427|440|454|502)\b/i;
/** Trim words that mark a performance version. Model names are left out: a trim says which version of the car this is. */
const PERFORMANCE_TRIM = / (z06|zr1|z51|amg|ss|1ss|2ss|r t|superveloce|speciale|dark horse|super bee|gt2|gt3|rs|svr|trx|hellcat|turbo s|shaker|pro touring) /;
const RESTO_MOD = / (resto mod|restomod|pro touring) /;
const RESTORED = / (restored|restoration) /;
const OFF_ROAD = / (4x4|sasquatch|wildtrak|off road|scout|suspension|squared) /;

const TRAITS: TraitDefinition[] = [
  { id: "twin_turbo", label: "Twin-turbo engine", facet: "aspiration", find: inEngine(/twin[\s-]?turbo|bi-?turbo/i) },
  { id: "turbo", label: "Turbocharged engine", facet: "aspiration", find: inEngine(TURBO) },
  { id: "supercharged", label: "Supercharged engine", facet: "aspiration", find: inEngine(SUPERCHARGED) },
  {
    id: "naturally_aspirated", label: "Naturally aspirated engine", facet: "aspiration",
    find: (vehicle) => (engineText(vehicle) && vehicle.fuelType !== "electric" && !TURBO.test(engineText(vehicle)) && !SUPERCHARGED.test(engineText(vehicle)) ? engineText(vehicle) : null),
  },
  { id: "four_cyl", label: "Four-cylinder engine", facet: "engine", find: inEngine(/\b[ih]-?4\b|four[\s-]cyl/i) },
  { id: "six_cyl", label: "Six-cylinder engine", facet: "engine", find: inEngine(/\b[vih]-?6\b|flat[\s-]?6/i) },
  { id: "v8", label: "V8 engine", facet: "engine", find: inEngine(V8) },
  { id: "v10", label: "V10 engine", facet: "engine", find: inEngine(/\bv-?10\b/i) },
  { id: "v12", label: "V12 engine", facet: "engine", find: (vehicle) => inEngine(/\bv-?12\b/i)(vehicle) ?? (/\bv12\b/i.test(trimText(vehicle)) ? trimText(vehicle) : null) },
  { id: "electric_motor", label: "Electric motor", facet: "engine", find: (vehicle) => (vehicle.fuelType === "electric" ? engineText(vehicle) || "electric" : null) },
  { id: "premium_fuel", label: "Premium fuel", facet: "fuel_grade", find: inEngine(/premium/i) },
  { id: "regular_fuel", label: "Regular fuel", facet: "fuel_grade", find: inEngine(/regular/i) },
  { id: "diesel", label: "Diesel", facet: "fuel_grade", find: (vehicle) => (vehicle.fuelType === "diesel" ? engineText(vehicle) || "diesel" : null) },
  { id: "electric", label: "Electric", facet: "fuel_grade", find: (vehicle) => (vehicle.fuelType === "electric" ? "electric" : null) },
  { id: "hybrid", label: "Hybrid", facet: "fuel_grade", find: (vehicle) => (vehicle.fuelType === "hybrid" || vehicle.fuelType === "phev" ? vehicle.fuelType : null) },
  { id: "manual", label: "Manual transmission", facet: "transmission", find: (vehicle) => (vehicle.transmission === "manual" ? "manual" : null) },
  { id: "automatic", label: "Automatic transmission", facet: "transmission", find: (vehicle) => (vehicle.transmission === "automatic" ? "automatic" : null) },
  { id: "performance_trim", label: "Performance trim", facet: "trim", find: inTrim(PERFORMANCE_TRIM) },
  { id: "resto_mod", label: "Resto-mod", facet: "trim", find: inTrim(RESTO_MOD) },
  { id: "restored", label: "Restored", facet: "trim", find: inTrim(RESTORED) },
  { id: "off_road_package", label: "Off-road package", facet: "trim", find: inTrim(OFF_ROAD) },
  ...(["coupe", "convertible", "sedan", "suv", "truck", "hatchback", "wagon", "minivan"] as const).map((body): TraitDefinition => ({
    id: `body_${body}`, label: body === "suv" ? "SUV" : `${body[0].toUpperCase()}${body.slice(1)}`, facet: "body",
    find: (vehicle) => (vehicle.bodyType === body ? body : null),
  })),
  ...(["RWD", "AWD", "4WD", "FWD"] as const).map((drive): TraitDefinition => ({
    id: `drive_${drive.toLowerCase()}`, label: drive, facet: "drivetrain", find: (vehicle) => (vehicle.drivetrain === drive ? drive : null),
  })),
  {
    id: "classic", label: `Classic (${VEHICLE_AGE_WORDS.classic}+ years old)`, facet: "era",
    find: (vehicle, currentYear) => (currentYear - vehicle.year >= VEHICLE_AGE_WORDS.classic ? String(vehicle.year) : null),
  },
  {
    id: "modern", label: `Modern (${TRAIT_BANDS.modernYears} years old or newer)`, facet: "era",
    find: (vehicle, currentYear) => (currentYear - vehicle.year <= TRAIT_BANDS.modernYears ? String(vehicle.year) : null),
  },
  ...TRAIT_BANDS.price.map((band): TraitDefinition => ({
    id: band.id, label: band.label, facet: "price",
    find: (vehicle) => (vehicle.price >= band.min && vehicle.price < band.max ? money(vehicle.price) : null),
  })),
  {
    id: "low_mileage", label: `Low mileage (under ${TRAIT_BANDS.lowMileage.toLocaleString("en-US")} km)`, facet: "mileage",
    find: (vehicle) => (vehicle.mileage < TRAIT_BANDS.lowMileage ? `${vehicle.mileage.toLocaleString("en-US")} km` : null),
  },
  {
    id: "high_mileage", label: `High mileage (over ${TRAIT_BANDS.highMileage.toLocaleString("en-US")} km)`, facet: "mileage",
    find: (vehicle) => (vehicle.mileage > TRAIT_BANDS.highMileage ? `${vehicle.mileage.toLocaleString("en-US")} km` : null),
  },
];

const BY_ID = new Map(TRAITS.map((trait) => [trait.id, trait]));

/** The display label for a trait id, or null when the id is not a trait. */
export function traitLabel(id: string): string | null {
  return BY_ID.get(id)?.label ?? null;
}

/** Which facets the listing says something about. Facets it is silent on are unknown and never count against the vehicle. */
function knownFacets(vehicle: TraitVehicle): Set<TraitFacet> {
  const known = new Set<TraitFacet>(["body", "drivetrain", "era", "price", "mileage"]);
  const engine = engineText(vehicle);
  if (engine || vehicle.fuelType === "electric") {
    known.add("engine");
    known.add("aspiration");
  }
  if (vehicle.fuelType !== "gas" || /premium|regular/i.test(engine)) known.add("fuel_grade");
  if (vehicle.transmission) known.add("transmission");
  if (trimText(vehicle)) known.add("trim");
  return known;
}

export interface DerivedTraits {
  /** Trait id → the listing words it came from. */
  traits: Map<string, string>;
  known: Set<TraitFacet>;
}

/** Derives a vehicle's traits from its listing fields. */
export function deriveVehicleTraits(vehicle: TraitVehicle, currentYear: number = new Date().getFullYear()): DerivedTraits {
  const traits = new Map<string, string>();
  for (const trait of TRAITS) {
    const source = trait.find(vehicle, currentYear);
    if (source !== null) traits.set(trait.id, source);
  }
  return { traits, known: knownFacets(vehicle) };
}

/** One trait a question was read as, and how much it matters to the reading. */
export interface ReadingTrait {
  trait: string;
  importance: "core" | "nice";
}

const WEIGHT = { core: 2, nice: 1 } as const;

/** Picks grouped by facet: traits in the same facet are alternatives ("twin-turbo or supercharged"). */
function byFacet(reading: ReadingTrait[]): Map<TraitFacet, { ids: string[]; weight: number }> {
  const groups = new Map<TraitFacet, { ids: string[]; weight: number }>();
  for (const pick of reading) {
    const trait = BY_ID.get(pick.trait);
    if (!trait) continue;
    const group = groups.get(trait.facet) ?? { ids: [], weight: 0 };
    group.ids.push(trait.id);
    group.weight = Math.max(group.weight, WEIGHT[pick.importance]);
    groups.set(trait.facet, group);
  }
  return groups;
}

export interface TraitFit {
  /** Share of the checkable reading the vehicle meets, 0–1. Null when nothing in the reading can be checked for this vehicle. */
  fit: number | null;
  /** The traits it has, with the listing words behind each. */
  matched: { id: string; label: string; source: string }[];
}

/**
 * How well a vehicle fits a reading. Each facet counts once: core facets
 * weigh 2, nice-to-have facets 1. Facets the listing is silent on are left
 * out of both sides, so missing data is neutral.
 */
export function traitFit(derived: DerivedTraits, reading: ReadingTrait[]): TraitFit {
  let possible = 0;
  let met = 0;
  const matched: TraitFit["matched"] = [];
  for (const [facet, group] of byFacet(reading)) {
    if (!derived.known.has(facet)) continue;
    possible += group.weight;
    const hit = group.ids.find((id) => derived.traits.has(id));
    if (hit) {
      met += group.weight;
      matched.push({ id: hit, label: BY_ID.get(hit)!.label, source: derived.traits.get(hit)! });
    }
  }
  return { fit: possible === 0 ? null : met / possible, matched };
}

/** Whether a fit is good enough for the vehicle to count as what the question describes. */
export function fitsReading(fit: TraitFit): boolean {
  return fit.fit !== null && fit.fit >= READING_FIT.min;
}

/** A short explanation of why a vehicle fits, citing the listing words: 'Twin-turbo engine, premium fuel ("Twin Turbo Premium V-8")'. */
export function explainFit(fit: TraitFit): string {
  const bySource = new Map<string, string[]>();
  for (const item of fit.matched) bySource.set(item.source, [...(bySource.get(item.source) ?? []), item.label]);
  return [...bySource].map(([source, labels]) => {
    const joined = labels.join(", ");
    // A source the label already says ("manual", "coupe", "1972") adds nothing.
    const redundant = labels.some((label) => label.toLowerCase().includes(source.toLowerCase())) || /^\d{4}$/.test(source);
    return redundant ? joined : `${joined} ("${source}")`;
  }).join("; ");
}

/** The reading as display text: alternatives in a facet joined by "or", facets by " · ". */
export function describeReading(reading: ReadingTrait[]): string {
  return [...byFacet(reading).values()].map((group) => group.ids.map((id) => BY_ID.get(id)!.label).join(" or ")).join(" · ");
}

/** One trait in a dealership's stock, for the AI to choose from. */
export interface CatalogueEntry {
  id: string;
  label: string;
  facet: TraitFacet;
  count: number;
  examples: string[];
}

/** Every trait present in the given vehicles, with how many have it and example listing words. Traits no vehicle has are left out. */
export function buildCatalogue(derived: DerivedTraits[]): CatalogueEntry[] {
  return TRAITS.flatMap((trait) => {
    const sources = derived.flatMap((item) => (item.traits.has(trait.id) ? [item.traits.get(trait.id)!] : []));
    if (sources.length === 0) return [];
    const examples = [...new Set(sources)].filter((source) => source.length > 3).slice(0, 2);
    return [{ id: trait.id, label: trait.label, facet: trait.facet, count: sources.length, examples }];
  });
}

/** The catalogue as prompt text, one trait per line. */
export function catalogueText(catalogue: CatalogueEntry[]): string {
  return catalogue.map((entry) => `${entry.id} — ${entry.label} — ${entry.count} ${entry.count === 1 ? "car" : "cars"}${entry.examples.length ? ` — e.g. ${entry.examples.map((example) => `"${example}"`).join(", ")}` : ""}`).join("\n");
}

/** A reading in URL form: "performance_trim:core,drive_rwd:nice". */
export function readingToParam(reading: ReadingTrait[]): string {
  return reading.map((pick) => `${pick.trait}:${pick.importance}`).join(",");
}

/** A reading read back from the URL. Unknown traits and malformed parts are dropped. */
export function readingFromParam(value: string | undefined): ReadingTrait[] {
  if (!value) return [];
  return value.split(",").flatMap((part): ReadingTrait[] => {
    const [trait, importance] = part.split(":");
    return BY_ID.has(trait) && (importance === "core" || importance === "nice") ? [{ trait, importance }] : [];
  }).slice(0, 8);
}
