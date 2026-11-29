/**
 * Maps free-text vehicle attributes to one standard value so that
 * "all-wheel drive", "xDrive" and "AWD" are all searchable as "AWD".
 */

export const BODY_TYPES = ["sedan", "suv", "truck", "coupe", "convertible", "hatchback", "minivan", "wagon"] as const;
export const DRIVETRAINS = ["AWD", "4WD", "FWD", "RWD"] as const;
export const FUEL_TYPES = ["gas", "hybrid", "phev", "electric", "diesel"] as const;

export type BodyType = (typeof BODY_TYPES)[number];
export type Drivetrain = (typeof DRIVETRAINS)[number];
export type FuelType = (typeof FUEL_TYPES)[number];

const BODY_TYPE_SYNONYMS: Record<string, BodyType> = {
  sedan: "sedan", saloon: "sedan", "4 door": "sedan", "four door": "sedan",
  suv: "suv", crossover: "suv", cuv: "suv", "sport utility": "suv", "sport utility vehicle": "suv",
  truck: "truck", pickup: "truck", "pickup truck": "truck", "pick up": "truck",
  coupe: "coupe", "sports car": "coupe", "2 door": "coupe", "two door": "coupe",
  convertible: "convertible", cabriolet: "convertible", roadster: "convertible", "drop top": "convertible",
  hatchback: "hatchback", hatch: "hatchback",
  minivan: "minivan", van: "minivan", "mini van": "minivan",
  wagon: "wagon", estate: "wagon", "station wagon": "wagon",
};

const DRIVETRAIN_SYNONYMS: Record<string, Drivetrain> = {
  awd: "AWD", "all wheel drive": "AWD", "all wheel": "AWD", xdrive: "AWD", quattro: "AWD", "4motion": "AWD",
  "4matic": "AWD", "sh awd": "AWD", "symmetrical awd": "AWD",
  "4wd": "4WD", "4x4": "4WD", "four wheel drive": "4WD", "4 wheel drive": "4WD",
  fwd: "FWD", "front wheel drive": "FWD", "front wheel": "FWD",
  rwd: "RWD", "rear wheel drive": "RWD", "rear wheel": "RWD",
};

const FUEL_TYPE_SYNONYMS: Record<string, FuelType> = {
  gas: "gas", gasoline: "gas", petrol: "gas",
  hybrid: "hybrid", hev: "hybrid",
  phev: "phev", "plug in hybrid": "phev", "plug in": "phev",
  electric: "electric", ev: "electric", bev: "electric", "battery electric": "electric",
  diesel: "diesel",
};

/**
 * Brands written the way the trade writes them. Anything not listed keeps the
 * customer's own words, title-cased; comparisons ignore case either way.
 */
const CANONICAL_MAKES = [
  "Acura", "Alfa Romeo", "Aston Martin", "Audi", "Bentley", "BMW", "Bugatti", "Buick", "Cadillac", "Chevrolet", "Chrysler",
  "Dodge", "Ferrari", "Fiat", "Ford", "Genesis", "GMC", "Honda", "HUMMER", "Hyundai", "Infiniti", "International", "Jaguar",
  "Jeep", "Kia", "Koenigsegg", "Lamborghini", "Land Rover", "Lexus", "Lincoln", "Lotus", "Lucid", "Maserati", "Mazda",
  "McLaren", "Mercedes-Benz", "MINI", "Mitsubishi", "Nissan", "Oldsmobile", "Plymouth", "Polestar", "Pontiac", "Porsche",
  "Ram", "Rivian", "Rolls-Royce", "Studebaker", "Subaru", "Tesla", "Toyota", "Volkswagen", "Volvo",
];

/**
 * Nicknames and abbreviations. Kept deliberately short: an alias is only added
 * when it cannot mean anything else in a car conversation ("ram" is the brand,
 * but "rover" alone is left out because "Range Rover" is a model).
 */
const MAKE_ALIASES: Record<string, string> = {
  ...Object.fromEntries(CANONICAL_MAKES.map((make) => [cleanText(make), make])),
  chevy: "Chevrolet", vw: "Volkswagen", merc: "Mercedes-Benz", mercedes: "Mercedes-Benz", benz: "Mercedes-Benz",
  "mercedes amg": "Mercedes-Benz", amg: "Mercedes-Benz", beemer: "BMW", bimmer: "BMW", lambo: "Lamborghini",
  caddy: "Cadillac", vette: "Chevrolet", "alfa": "Alfa Romeo", "aston": "Aston Martin", "rolls": "Rolls-Royce",
};

/** Lowercases, replaces punctuation with spaces and collapses whitespace. */
export function cleanText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function titleCase(value: string): string {
  return value.replace(/\b[a-z]/g, (char) => char.toUpperCase());
}

export function normalizeBodyType(value: string): BodyType | null {
  const cleaned = cleanText(value);
  return BODY_TYPE_SYNONYMS[cleaned] ?? BODY_TYPE_SYNONYMS[cleaned.replace(/s$/, "")] ?? null;
}

export function normalizeDrivetrain(value: string): Drivetrain | null {
  return DRIVETRAIN_SYNONYMS[cleanText(value)] ?? null;
}

export function normalizeFuelType(value: string): FuelType | null {
  return FUEL_TYPE_SYNONYMS[cleanText(value)] ?? null;
}

/** A brand in its canonical spelling ("mclaren" → "McLaren", "chevy" → "Chevrolet"). */
export function normalizeMake(value: string): string {
  const cleaned = cleanText(value);
  return MAKE_ALIASES[cleaned] ?? titleCase(cleaned);
}

/** True when two brand names mean the same brand, whatever their case or spelling ("Mclaren" and "McLaren"). */
export function sameMake(a: string, b: string): boolean {
  return cleanText(normalizeMake(a)) === cleanText(normalizeMake(b));
}

/** Every alias and canonical spelling of brands, for reading free text. */
export function makeAliases(): Record<string, string> {
  return MAKE_ALIASES;
}

/** Features and models are compared in cleaned lowercase form. */
export function normalizeFreeText(value: string): string {
  return cleanText(value);
}

/** AWD and 4WD both satisfy a request for either: each drives all four wheels. */
export function drivetrainSatisfies(vehicle: string, wanted: string): boolean {
  const allWheel = new Set(["AWD", "4WD"]);
  return vehicle === wanted || (allWheel.has(vehicle) && allWheel.has(wanted));
}

export type PreferenceCategory =
  | "make" | "model" | "body_type" | "drivetrain" | "fuel_type" | "transmission" | "feature"
  | "budget_min" | "budget_max" | "budget_flexibility" | "mileage_max" | "year_min" | "year_max" | "use_case" | "performance";

/**
 * Standard form of a preference value for its category, or null when the text
 * cannot be mapped to a known value (the raw text is still stored).
 */
export function normalizePreferenceValue(category: PreferenceCategory, value: string): string | null {
  switch (category) {
    case "make":
      return normalizeMake(value);
    case "body_type":
      return normalizeBodyType(value);
    case "drivetrain":
      return normalizeDrivetrain(value);
    case "fuel_type":
      return normalizeFuelType(value);
    case "budget_flexibility":
      return /strict|firm|hard|max/.test(cleanText(value)) ? "strict" : "flexible";
    case "model":
    case "feature":
    case "transmission":
    case "use_case":
    case "performance":
      return normalizeFreeText(value);
    default:
      return null;
  }
}

function scan<T extends string>(text: string, synonyms: Record<string, T>): T[] {
  const padded = ` ${cleanText(text)} `;
  const found = new Set<T>();
  for (const [phrase, value] of Object.entries(synonyms)) {
    if (padded.includes(` ${phrase} `) || padded.includes(` ${phrase}s `)) found.add(value);
  }
  return [...found];
}

/** Body types mentioned anywhere in free text ("AWD SUVs or a crossover" → ["suv"]). */
export function scanBodyTypes(text: string): BodyType[] {
  return scan(text, BODY_TYPE_SYNONYMS);
}

export function scanDrivetrains(text: string): Drivetrain[] {
  return scan(text, DRIVETRAIN_SYNONYMS);
}

export function scanFuelTypes(text: string): FuelType[] {
  return scan(text, FUEL_TYPE_SYNONYMS);
}
