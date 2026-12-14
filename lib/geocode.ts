/**
 * Server-side geocoding of a tree's places, for the map.
 *
 * French communes go to geo.api.gouv.fr (official, no key, generous limits),
 * which also knows the department. Everything else goes to Nominatim, whose
 * usage policy allows one request per second with an identifying User-Agent;
 * the contact part comes from GEOCODER_CONTACT in .env.
 */

const NOMINATIM_USER_AGENT = `Genealogie-app/1.0${process.env.GEOCODER_CONTACT ? ` (${process.env.GEOCODER_CONTACT})` : ""}`;

export type GeoHit = {
  latitude: number;
  longitude: number;
  department: string | null;
  region: string | null;
  country: string | null;
};

type PlaceInput = {
  name: string;
  department: string | null;
  region: string | null;
  country: string | null;
};

const strip = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** "Riom (63)" → { name: "Riom", dept: "63" }; "Saint-Flour, Cantal" → name + dept. */
function splitName(raw: string): { name: string; dept: string | null } {
  const paren = raw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (paren) return { name: paren[1].trim(), dept: paren[2].trim() };
  const comma = raw.split(",").map((p) => p.trim()).filter(Boolean);
  if (comma.length > 1) return { name: comma[0], dept: comma[1] };
  return { name: raw.trim(), dept: null };
}

type Commune = {
  nom: string;
  centre?: { coordinates: [number, number] };
  departement?: { code: string; nom: string };
  region?: { nom: string };
};

async function geocodeFrance(p: PlaceInput): Promise<GeoHit | null> {
  const { name, dept } = splitName(p.name);
  const deptHint = p.department ?? dept;
  const url = new URL("https://geo.api.gouv.fr/communes");
  url.searchParams.set("nom", name);
  url.searchParams.set("fields", "nom,centre,departement,region");
  url.searchParams.set("boost", "population");
  url.searchParams.set("limit", "10");
  if (deptHint && /^(\d{2,3}|2[AB])$/i.test(deptHint)) url.searchParams.set("codeDepartement", deptHint.toUpperCase());

  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const list = ((await res.json()) as Commune[]).filter((c) => c.centre);
  if (!list.length) return null;

  // Exact name first (accents and hyphens ignored), then the hinted department.
  const target = strip(name);
  const hint = deptHint ? strip(deptHint) : null;
  const exact = list.filter((c) => strip(c.nom) === target);
  if (!exact.length) return null; // a fuzzy guess on the map is worse than none
  const pick =
    (hint && exact.find((c) => c.departement && (strip(c.departement.nom) === hint || c.departement.code === deptHint))) || exact[0];
  const [lng, lat] = pick.centre!.coordinates;
  return {
    latitude: lat,
    longitude: lng,
    department: pick.departement?.nom ?? null,
    region: pick.region?.nom ?? null,
    country: "France",
  };
}

type NominatimItem = { lat: string; lon: string; address?: { county?: string; state?: string; country?: string } };

let lastNominatim = 0;

async function geocodeWorld(p: PlaceInput): Promise<GeoHit | null> {
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();

  const q = [p.name, p.department, p.region, p.country].filter(Boolean).join(", ");
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", q);
  url.searchParams.set("format", "json");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "1");
  url.searchParams.set("accept-language", "fr");
  const res = await fetch(url, {
    headers: { "User-Agent": NOMINATIM_USER_AGENT },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return null;
  const [hit] = (await res.json()) as NominatimItem[];
  if (!hit) return null;
  return {
    latitude: Number.parseFloat(hit.lat),
    longitude: Number.parseFloat(hit.lon),
    department: hit.address?.county ?? null,
    region: hit.address?.state ?? null,
    country: hit.address?.country ?? p.country,
  };
}

const FRANCE = new Set(["france", "fr"]);

export async function geocodePlace(p: PlaceInput): Promise<GeoHit | null> {
  const country = p.country ? strip(p.country) : null;
  try {
    if (!country || FRANCE.has(country)) {
      const fr = await geocodeFrance(p);
      if (fr) return fr;
      if (country) return null;
    }
    return await geocodeWorld(p);
  } catch {
    return null;
  }
}
