/**
 * Captures the vehicles currently for sale at August Luxury Motorcars and saves
 * them as the demo inventory in scripts/seed/data/inventory.json.
 *
 * Only pages the site's robots.txt allows are read: the sitemap, then one
 * public record per vehicle, one request at a time with a pause between them.
 * Only facts are kept (year, make, model, trim, specs, mileage, price), plus
 * the address of each listing's main photo. The photos themselves and the
 * dealership's written descriptions are not copied.
 *
 * Run with: npm run scrape:inventory   (then: npm run seed)
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { normalizeBodyType, normalizeDrivetrain } from "@/lib/matching/normalize";
import type { ScrapedVehicle } from "./seed/data/types";

const SITE = "https://www.augustmotorcars.com";
const USER_AGENT = "Mozilla/5.0 (compatible; deadstock-demo-inventory/1.0)";
const PAUSE_MS = 1200;
const OUTPUT = path.join(process.cwd(), "scripts/seed/data/inventory.json");

async function fetchText(url: string): Promise<string> {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`${url} responded ${response.status}`);
  return response.text();
}

/** Listings currently for sale are the vehicle URLs the sitemap gives top priority; sold ones stay listed at a lower priority. */
function currentListingIds(sitemap: string): string[] {
  const ids: string[] = [];
  for (const block of sitemap.match(/<url>[\s\S]*?<\/url>/g) ?? []) {
    const id = block.match(/<loc>[^<]*\/used-vehicle-[^<]*-c-(\d+)\/<\/loc>/)?.[1];
    if (id && /<priority>1\.0<\/priority>/.test(block)) ids.push(id);
  }
  return ids;
}

const decode = (value: string) => value.replace(/&amp;/g, "&").replace(/&#0?39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();

function fuelFromEngine(engine: string, model: string): string {
  const text = `${engine} ${model}`.toLowerCase();
  const electric = /\belectric\b|\bev\b/.test(text);
  if (/plug-in/.test(text)) return "phev";
  if (/hybrid/.test(text) || (electric && /gas/.test(text))) return "hybrid";
  if (electric) return "electric";
  if (/diesel/.test(text)) return "diesel";
  return "gas";
}

/**
 * Body type for well-known models where the listing leaves the field blank
 * (mostly classics). Models not listed here are skipped rather than guessed.
 */
const BODY_TYPE_BY_MODEL: Record<string, string> = {
  corvette: "coupe", camaro: "coupe", firebird: "coupe", charger: "coupe", diablo: "coupe", aventador: "coupe",
  "650s": "coupe", "300zx": "coupe", "911 carrera": "coupe",
  bronco: "suv", defender: "suv", harvester: "suv",
  silverado: "truck", "c-10": "truck", "3100": "truck", "el camino": "truck",
};

/** Drive type for the same blank-field models. C-series Chevrolet trucks are two-wheel drive; the off-roaders are four-wheel drive. */
const DRIVETRAIN_BY_MODEL: Record<string, string> = {
  corvette: "RWD", camaro: "RWD", firebird: "RWD", charger: "RWD", diablo: "RWD", "650s": "RWD", "300zx": "RWD",
  "911 carrera": "RWD", silverado: "RWD", "c-10": "RWD", "3100": "RWD", "el camino": "RWD",
  bronco: "4WD", defender: "4WD", harvester: "4WD",
};

function bodyTypeFor(listed: string, model: string, trim: string): string | null {
  const stated = normalizeBodyType(listed);
  if (stated) return stated;
  const known = BODY_TYPE_BY_MODEL[model.toLowerCase()];
  if (!known) return null;
  if (/pickup/i.test(trim)) return "truck";
  return known === "coupe" && /convertible|cabriolet|spider|spyder|roadster/i.test(trim) ? "convertible" : known;
}

/** The listing's main photo. Only the address is kept; the picture itself stays on the dealership's site. */
function imageUrlFrom(body: string): string | null {
  const url = body.match(/"og:image"\s*:\s*"([^"]+)"/)?.[1]?.replace(/\\\//g, "/");
  // "/main/f/" is the listing-card size, about a quarter of the weight of the full-size "/main/l/".
  return url?.startsWith(`${SITE}/imagetag/`) ? url.replace("/main/l/", "/main/f/") : null;
}

/** Reads one vehicle record, or says why it cannot be used as a car in the demo inventory. */
function parseVehicle(id: string, body: string): { vehicle: ScrapedVehicle } | { skipped: string } {
  const field = (name: string) => decode(body.match(new RegExp(`"${name}"\\s*:\\s*"([^"]*)"`))?.[1] ?? "");
  const spec = (label: string) => decode(body.match(new RegExp(`<strong>${label}</strong>\\s*<span>([^<]*)</span>`))?.[1] ?? "");

  const year = Number(field("vehicleModelDate"));
  const make = field("brand");
  const model = field("model");
  const label = `${year} ${make} ${model}`;
  const price = Number(body.match(/"price"\s*:\s*"(\d+)"/)?.[1] ?? 0);
  const mileage = Number(body.match(/"mileageFromOdometer"[\s\S]{0,120}?"value"\s*:\s*"(\d+)"/)?.[1] ?? 0);
  const bodyType = bodyTypeFor(field("bodyType"), model, field("vehicleConfiguration"));
  const drivetrain = normalizeDrivetrain(spec("Drive Type")) ?? DRIVETRAIN_BY_MODEL[model.toLowerCase()] ?? null;

  if (!year || !make || !model) return { skipped: `record ${id}: missing year, make or model` };
  if (price <= 0) return { skipped: `${label}: no listed price` };
  if (!bodyType) return { skipped: `${label}: body type "${field("bodyType")}" is not a car type the app knows` };
  if (!drivetrain) return { skipped: `${label}: drive type "${spec("Drive Type")}" not recognised` };

  const engine = field("vehicleEngine");
  return {
    vehicle: {
      sourceId: id,
      stockNumber: spec("Stock"),
      vin: field("vehicleIdentificationNumber"),
      year, make, model,
      trim: field("vehicleConfiguration"),
      bodyType, drivetrain,
      fuelType: fuelFromEngine(engine, model),
      transmission: /manual/i.test(field("vehicleTransmission")) && !/auto/i.test(field("vehicleTransmission")) ? "manual" : "automatic",
      engine,
      mileage, price,
      color: field("color"),
      imageUrl: imageUrlFrom(body),
    },
  };
}

/**
 * Listings without photos yet all point at the same "photos coming soon"
 * picture. Real photos differ in size, so any size shared by several vehicles
 * is that placeholder and is dropped; the app then shows its own neutral tile.
 */
async function dropPlaceholderPhotos(vehicles: ScrapedVehicle[]): Promise<void> {
  const sizes = new Map<string, string>();
  for (const vehicle of vehicles) {
    if (!vehicle.imageUrl) continue;
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS / 4));
    const response = await fetch(vehicle.imageUrl, { method: "HEAD", headers: { "User-Agent": USER_AGENT } }).catch(() => null);
    const size = response?.ok ? response.headers.get("content-length") : null;
    if (size) sizes.set(vehicle.sourceId, size);
    else vehicle.imageUrl = null;
  }
  const counts = new Map<string, number>();
  for (const size of sizes.values()) counts.set(size, (counts.get(size) ?? 0) + 1);
  let dropped = 0;
  for (const vehicle of vehicles) {
    if (vehicle.imageUrl && (counts.get(sizes.get(vehicle.sourceId) ?? "") ?? 0) > 1) {
      vehicle.imageUrl = null;
      dropped += 1;
    }
  }
  console.log(`Photos: ${vehicles.filter((vehicle) => vehicle.imageUrl).length} kept, ${dropped} placeholders dropped.`);
}

async function main() {
  const ids = currentListingIds(await fetchText(`${SITE}/sitemap.xml`));
  console.log(`Found ${ids.length} current listings.`);

  const vehicles: ScrapedVehicle[] = [];
  const skipped: string[] = [];
  for (const id of ids) {
    await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    try {
      const parsed = parseVehicle(id, await fetchText(`${SITE}/api/cars/${id}`));
      if ("vehicle" in parsed) vehicles.push(parsed.vehicle);
      else skipped.push(parsed.skipped);
    } catch (error) {
      skipped.push(`record ${id}: ${error instanceof Error ? error.message : "request failed"}`);
    }
  }

  await dropPlaceholderPhotos(vehicles);
  vehicles.sort((a, b) => a.make.localeCompare(b.make) || a.model.localeCompare(b.model) || a.year - b.year || a.sourceId.localeCompare(b.sourceId));
  writeFileSync(OUTPUT, `${JSON.stringify({ source: `${SITE}/used-vehicles/`, capturedOn: new Date().toISOString().slice(0, 10), vehicles }, null, 2)}\n`);
  console.log(`Saved ${vehicles.length} vehicles to ${path.relative(process.cwd(), OUTPUT)}.`);
  if (skipped.length > 0) console.log(`Skipped ${skipped.length}:\n  ${skipped.join("\n  ")}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
