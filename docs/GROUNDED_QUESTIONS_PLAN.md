# Grounded reading of vague questions

**Status:** built (D45), with no migration: traits are derived per question. It replaces the free-text interpretation added in D44.

## Problem

Today a vague question such as "track car" is read by the AI in its own words: "lightweight, high-performance sports cars for track days". That reading is invented. Nothing in our data records "lightweight", so the reading can only steer the text search loosely. It cannot be checked against the cars, and it can't explain why a car fits.

The reading should use only things our inventory actually records. For "track car" that means traits like *twin-turbo or supercharged*, *premium fuel*, *V8 or larger*, *manual*, *performance trim (Z06, ZR1, Superveloce…)*, *coupe*, *RWD*. Each of those exists on real vehicles, so the system can count them, show them, and score cars against them.

## What the data actually holds

From the 68 vehicles in `scripts/seed/data/inventory.json`:

| Source field | What it gives | Vehicles |
|---|---|---|
| `engine` (free text, 55 distinct) | twin-turbo 14, any turbo 17, supercharged 6, premium fuel 20, regular fuel 2, V8 39, V10 2, V12 3, six-cylinder 11, four-cylinder 2, electric 1 | 61 have text, 7 are empty |
| `trim` (free text, 62 distinct) | performance trims (Z06, ZR1, AMG, Superveloce, Speciale, Dark Horse, SS, R/T, Z51…) 17; restored / resto-mod 6; off-road packages (4x4 Squared, Sasquatch, Scout II) | 65 |
| `transmission` | manual 19, automatic 49 | all |
| `body_type`, `drivetrain`, `fuel_type` | already standard values | all |
| `year`, `price`, `mileage` | ranges: 1956–2026, $22,990–$1,699,990, 0–250,420 km | all |
| `features` | empty (the listing doesn't publish equipment) | none |

Two things follow. First, **missing is not the same as no.** A 1967 Corvette's engine is "427 V8", which doesn't say what fuel it takes. It must not be marked down for lacking "premium fuel". Second, **only some vague words can be grounded.** "Premium fuel" is grounded on about 20 cars. "Lightweight", "comfortable" or "good on gas" can't be grounded on any, and the reading should leave them out instead of guessing.

## Design

### 1. Vehicle traits: one standard vocabulary, derived by code

A pure function, `deriveVehicleTraits(vehicle)` in `lib/matching/traits.ts`, turns the messy text into standard traits. It doesn't use AI.

| Facet | Values | Read from |
|---|---|---|
| Aspiration | `twin_turbo`, `turbo`, `supercharged`, `naturally_aspirated`* | engine |
| Engine layout | `four_cyl`, `six_cyl`, `v8`, `v10`, `v12`, `electric_motor` | engine ("350ci", "Big Block", "Hemi" count as V8) |
| Fuel grade | `premium_fuel`, `regular_fuel`, `diesel`, `electric`, `hybrid` | engine, fuel_type |
| Transmission | `manual`, `automatic` | transmission |
| Trim character | `performance_trim`, `restored`, `resto_mod`, `off_road_package`, `luxury_trim` | trim (reuses `PERFORMANCE_WORDS` from `score.ts`, moved here) |
| Body / drivetrain | existing standard values | body_type, drivetrain |
| Era | `classic` (30+ years old, reuses `VEHICLE_AGE_WORDS`), `modern` | year |
| Price band | `under_50k`, `50k_150k`, `150k_500k`, `over_500k` | price |
| Mileage band | `low_mileage` (under 10,000 km), `high_mileage` (over 100,000 km) | mileage |

\* `naturally_aspirated` is set only when the engine text is present and names no turbo or supercharger. Empty engine text gives no aspiration trait at all, so it counts as unknown.

The patterns and bands live in config (`lib/matching/weights.ts`, next to `VEHICLE_AGE_WORDS`), so they can be adjusted in one place. Every trait carries the source words it came from ("Twin Turbo Premium Unleaded V-8"), so the UI can say why a car has it.

### 2. Derived when a question is asked, not stored

Traits are worked out from the existing columns each time a question is asked: Insights already loads the dealership's available vehicles for matching, and deriving traits for them is pure in-memory work (well under a millisecond for 68 cars, fine for thousands). No migration and no backfill.

*At larger scale* (tens of thousands of vehicles), the same function would fill a stored `traits text[]` column with a GIN index, written by the seed, the inventory import and the new-vehicle form, so Postgres can count and filter by trait. That step is deliberately not taken now.

### 3. A catalogue of what the dealership actually has

`getTraitCatalogue(db)` in `lib/search/catalogue.ts` returns every trait in the signed-in dealership's available stock, with its count, a label and two example source strings:

```
twin_turbo — "Twin-turbo engine" — 14 cars — e.g. "Twin Turbo Premium Gasoline V-8 4.0 L", "5.5L Twin-Turbo V8"
manual — "Manual transmission" — 19 cars
performance_trim — "Performance trim" — 17 cars — e.g. "Z06/Z07 3LZ Convertible", "LP 750-4 Superveloce"
…
```

It is built from the vehicles loaded with the signed-in user's client, so RLS scopes it to their dealership. A trait with zero cars never appears.

### 4. The AI picks from the catalogue and cannot invent

The search prompt gets the catalogue. For a vague question it returns traits as structured data:

```ts
grounded_traits: { trait: string; importance: "core" | "nice" }[]   // e.g. twin_turbo core, manual nice
ungrounded: string[]                                                // words it could not ground, e.g. "lightweight"
```

- Code drops any trait id that isn't in the catalogue, so a trait that isn't in stock can never reach the search. Nothing is guessed at.
- There is no more free-text `interpretation`. Code builds the "Read as" text from the catalogue labels: *Read as: Twin-turbo or supercharged · Premium fuel · Performance trim · Coupe · RWD — 11 cars in stock fit.*
- `ungrounded` words are shown quietly, for example *"lightweight" isn't recorded for our cars*, so the manager knows why it was ignored.
- Facts the question states (brand, budget, year…) remain the only hard filters, as now.

### 5. Scoring against the reading

`traitFit(vehicle.traits, reading)` is a pure function: matched weight ÷ weight that could be checked, with core = 2 and nice = 1. Facets where the car's data is unknown are left out of both sides, so missing data is neutral.

- **Which vehicles fit:** fit ≥ `READING_FIT_MIN` (config, start at 0.6). This answers "which track cars have the most matches?" with real cars.
- **Which customers fit:** customers whose good matches (from `lib/matching/service.ts`, as always) include a fitting vehicle, plus customers whose conversations mention the traits' words (full-text search on "turbo", "manual", "Z06"…). They are ordered by best vehicle fit, then text relevance, then intent.
- Each result gets evidence: *"Twin-turbo engine (Twin Turbo Premium Gasoline V-8 4.0 L) and manual"* for the car side, and the customer's own quote for the conversation side.

This replaces D44's ranking-only hints and narrow semantic margin as the main signal for vague questions. The meaning search stays as one more ordering signal, with the close-to-best rule.

### 6. Make the embeddings speak the same language

`vehicleEmbeddingText` adds the trait labels ("Twin-turbo engine, premium fuel, manual, performance trim"), so meaning search lines up with the catalogue. That needs a re-embed (`npm run embed:missing` after a reseed, or a forced re-embed of vehicles).

### 7. Without the AI

With no AI there is no grounded reading: the question runs as today's rule-based search, and a note says so. A small hand-written synonym list ("track" → performance_trim, manual…) was considered and rejected. It would be the invented reading again, only frozen.

## UI changes (kept minimal)

- Insights "Understood as": a single "Read as" line made of catalogue labels, with the count of fitting cars.
- Cards under the answer: limited to fitting vehicles, through the existing `vehicles=` mechanism (as with the vintage fix).
- No new controls. The manager doesn't pick traits; if the reading is wrong, they rephrase.

## Tests

- **Unit, `traits.test.ts`:** every distinct engine and trim string in `inventory.json` derives the expected traits. This covers "427 V8" (V8, no fuel grade), the empty engine (no engine traits), "Intercooled Turbo Diesel V-8" (turbo, diesel, V8) and "Electric".
- **Unit, `traitFit`:** unknown facets are neutral, core outweighs nice, and an empty reading fits everything.
- **Unit, schema:** a trait outside the catalogue is rejected, and the reading text is built only from labels.
- **Eval, new `npm run eval:vague`:** a fixed list ("track car", "work truck", "weekend cruiser", "collector car", "off-road rig", "daily driver") with the traits each must include and must not include. It is run by hand, since it depends on the AI.
- **Smoke:**
  - "track car" reads only catalogue traits.
  - Every fitting car has fit ≥ the minimum.
  - Customers' best matches are fitting cars.
  - "work truck" includes the truck buyers.

## Build order

1. `traits.ts` and its tests. Move `PERFORMANCE_WORDS` from `score.ts`.
2. Load available vehicles once per question and derive their traits in memory (no migration).
3. Catalogue query, then the prompt and dynamic schema.
4. `traitFit`, and wiring into `lib/insights/query.ts` and `lib/search/hybrid.ts`. Remove D44's free-text `interpretation` and hints.
5. Embedding text and re-embed.
6. Eval script, smoke checks, docs (README, CLAUDE.md commands, plan decision D45).

## Limits to state honestly

- Traits are only as good as the listing text. Older cars often have short engine descriptions, so they'll show fewer traits.
- Some everyday wishes ("good on gas", "comfortable", "lightweight") have nothing in our data to ground them. The reading will say so instead of guessing.
- The AI still decides which recorded traits a phrase implies. The difference is that it can only choose from what's in stock, and every choice is visible and checkable.
