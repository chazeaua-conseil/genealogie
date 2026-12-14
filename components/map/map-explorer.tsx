"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { Crosshair, Globe2, Loader2, MapPin, Route, SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { MapData } from "@/lib/map-data";
import type { FlyTarget, MapLine, MapMarker, MarkerGroup } from "./leaflet-map";
import { GeocodePanel } from "./geocode-panel";

const LeafletMap = dynamic(() => import("./leaflet-map"), {
  ssr: false,
  loading: () => (
    <div className="flex size-full items-center justify-center bg-muted/40 text-sm text-muted-foreground">
      <Loader2 className="mr-2 size-4 animate-spin" /> Chargement de la carte…
    </div>
  ),
});

export type MapPerson = { id: string; g: string | null; s: string | null; x: "M" | "F" | "U"; b: string | null; d: string | null };

const PALETTE = ["#2563eb", "#dc2626", "#059669", "#d97706", "#7c3aed", "#db2777", "#0891b2", "#65a30d"];
const OTHER = "#94a3b8";

type Cat = "birth" | "marriage" | "death" | "other";
const CATS: Array<{ id: Cat; label: string }> = [
  { id: "birth", label: "Naissances" },
  { id: "marriage", label: "Mariages" },
  { id: "death", label: "Décès" },
  { id: "other", label: "Autres" },
];
const catOf = (t: string): Cat =>
  t === "BIRTH" || t === "BAPTISM" ? "birth" : t === "MARRIAGE" || t === "DIVORCE" ? "marriage" : t === "DEATH" || t === "BURIAL" || t === "CREMATION" ? "death" : "other";
const GROUP_LABEL: Record<Cat, string> = { birth: "Naissances & baptêmes", marriage: "Mariages", death: "Décès & inhumations", other: "Autres événements" };

const surnameKey = (s: string | null) => (s ?? "").trim().toUpperCase() || "—";
const fullName = (p: MapPerson) => [p.g?.split(" ")[0], p.s].filter(Boolean).join(" ") || "Sans nom";

/**
 * World map of the family: one circle per place, sized by the number of
 * events there and coloured by the family name that dominates it. Filters by
 * family, event kind, period and direct line; optional arcs from birth place
 * to death place show where people moved.
 */
export function MapExplorer({
  data,
  persons,
  lineage,
  rootName,
  canEdit,
}: {
  data: MapData;
  persons: MapPerson[];
  lineage: string[];
  rootName: string | null;
  canEdit: boolean;
}) {
  const byId = useMemo(() => new Map(persons.map((p) => [p.id, p])), [persons]);
  const placeById = useMemo(() => new Map(data.places.map((p) => [p.id, p])), [data.places]);
  const lineageSet = useMemo(() => new Set(lineage), [lineage]);

  // Year bounds of the located events.
  const [minYear, maxYear] = useMemo(() => {
    const ys = data.events.filter((e) => placeById.has(e.p) && e.y !== null).map((e) => e.y!);
    return ys.length ? [Math.min(...ys), Math.max(...ys)] : [1600, new Date().getFullYear()];
  }, [data.events, placeById]);

  // Families ranked by how many located events they have.
  const families = useMemo(() => {
    const counts = new Map<string, Set<string>>();
    for (const e of data.events) {
      if (!placeById.has(e.p)) continue;
      for (const id of e.w) {
        const p = byId.get(id);
        if (!p) continue;
        const k = surnameKey(p.s);
        if (!counts.has(k)) counts.set(k, new Set());
        counts.get(k)!.add(id);
      }
    }
    return [...counts.entries()]
      .map(([name, set]) => ({ name, persons: set.size }))
      .sort((a, b) => b.persons - a.persons || a.name.localeCompare(b.name, "fr"));
  }, [data.events, placeById, byId]);
  const colorOf = useMemo(() => {
    const m = new Map(families.slice(0, PALETTE.length).map((f, i) => [f.name, PALETTE[i]]));
    return (k: string) => m.get(k) ?? OTHER;
  }, [families]);

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [cats, setCats] = useState<Set<Cat>>(new Set(["birth", "marriage", "death", "other"]));
  const [from, setFrom] = useState(minYear);
  const [to, setTo] = useState(maxYear);
  const [lineageOnly, setLineageOnly] = useState(false);
  const [migrations, setMigrations] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const [flyTo, setFlyTo] = useState<FlyTarget>(null);
  const [panel, setPanel] = useState(false);
  const [showAllFamilies, setShowAllFamilies] = useState(false);

  const fullRange = from <= minYear && to >= maxYear;

  const personOk = (id: string) => {
    const p = byId.get(id);
    if (!p) return false;
    if (lineageOnly && !lineageSet.has(id)) return false;
    if (selected.size && !selected.has(surnameKey(p.s))) return false;
    return true;
  };

  const filtered = useMemo(
    () =>
      data.events.filter((e) => {
        if (!placeById.has(e.p)) return false;
        if (!cats.has(catOf(e.t))) return false;
        if (e.y === null ? !fullRange : e.y < from || e.y > to) return false;
        return e.w.some(personOk);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [data.events, placeById, cats, from, to, fullRange, selected, lineageOnly, byId, lineageSet],
  );

  const markers: MapMarker[] = useMemo(() => {
    const agg = new Map<string, { n: number; fam: Map<string, number>; groups: Map<Cat, MarkerGroup["entries"]> }>();
    for (const e of filtered) {
      let a = agg.get(e.p);
      if (!a) agg.set(e.p, (a = { n: 0, fam: new Map(), groups: new Map() }));
      a.n++;
      const cat = catOf(e.t);
      if (!a.groups.has(cat)) a.groups.set(cat, []);
      for (const id of e.w) {
        const p = byId.get(id);
        if (!p) continue;
        const k = surnameKey(p.s);
        a.fam.set(k, (a.fam.get(k) ?? 0) + 1);
        a.groups.get(cat)!.push({ id, name: fullName(p), year: e.y });
      }
    }
    return [...agg.entries()].map(([pid, a]) => {
      const place = placeById.get(pid)!;
      const dominant = [...a.fam.entries()].sort((x, y) => y[1] - x[1])[0]?.[0] ?? "—";
      return {
        id: pid,
        lat: place.lat,
        lng: place.lng,
        radius: Math.min(26, 5 + Math.sqrt(a.n) * 3),
        color: colorOf(dominant),
        title: place.n,
        subtitle: [place.d, place.c].filter(Boolean).join(", ") || null,
        count: a.n,
        groups: CATS.filter((c) => a.groups.has(c.id)).map((c) => ({
          label: GROUP_LABEL[c.id],
          // Birth and baptism at the same place: list the person once.
          entries: a.groups
            .get(c.id)!
            .sort((x, y) => (x.year ?? 9999) - (y.year ?? 9999))
            .filter((e, i, arr) => arr.findIndex((o) => o.id === e.id) === i),
        })),
      };
    });
  }, [filtered, byId, placeById, colorOf]);

  const lines: MapLine[] = useMemo(() => {
    if (!migrations) return [];
    const birth = new Map<string, { p: string; y: number | null }>();
    const death = new Map<string, { p: string; y: number | null }>();
    for (const e of data.events) {
      if (!placeById.has(e.p) || e.w.length !== 1) continue;
      const c = catOf(e.t);
      const id = e.w[0];
      if (c === "birth" && (!birth.has(id) || e.t === "BIRTH")) birth.set(id, { p: e.p, y: e.y });
      if (c === "death" && (!death.has(id) || e.t === "DEATH")) death.set(id, { p: e.p, y: e.y });
    }
    const out: MapLine[] = [];
    for (const [id, b] of birth) {
      const d = death.get(id);
      if (!d || d.p === b.p || !personOk(id)) continue;
      const y = b.y ?? d.y;
      if (y !== null && !fullRange && (y < from || y > to)) continue;
      const pa = placeById.get(b.p)!;
      const pb = placeById.get(d.p)!;
      const p = byId.get(id)!;
      out.push({
        key: id,
        from: [pa.lat, pa.lng],
        to: [pb.lat, pb.lng],
        color: colorOf(surnameKey(p.s)),
        label: `${fullName(p)} : ${pa.n} → ${pb.n}`,
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [migrations, data.events, placeById, byId, colorOf, from, to, fullRange, selected, lineageOnly, lineageSet]);

  const countries = new Set(markers.map((m) => placeById.get(m.id)?.c ?? "France")).size;
  const topPlaces = [...markers].sort((a, b) => b.count - a.count).slice(0, 8);
  const visibleFamilies = showAllFamilies ? families : families.slice(0, 10);

  const toggleFamily = (name: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });

  const toggleCat = (c: Cat) =>
    setCats((prev) => {
      const next = new Set(prev);
      if (next.has(c)) {
        if (next.size > 1) next.delete(c);
      } else next.add(c);
      return next;
    });

  const filters = (
    <div className="space-y-6 p-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <Stat value={markers.length} label="lieux" />
        <Stat value={countries} label={countries > 1 ? "pays" : "pays"} />
        <Stat value={filtered.length} label="événements" />
      </div>

      <section>
        <SectionTitle>Événements</SectionTitle>
        <div className="flex flex-wrap gap-1.5">
          {CATS.map((c) => (
            <Chip key={c.id} active={cats.has(c.id)} onClick={() => toggleCat(c.id)}>
              {c.label}
            </Chip>
          ))}
        </div>
      </section>

      <section>
        <SectionTitle>
          Période <span className="font-normal normal-case tracking-normal text-foreground">{from} – {to}</span>
        </SectionTitle>
        <div className="space-y-1">
          <input type="range" min={minYear} max={maxYear} value={from} onChange={(e) => setFrom(Math.min(Number(e.target.value), to))} className="w-full accent-[var(--primary)]" aria-label="Année de début" />
          <input type="range" min={minYear} max={maxYear} value={to} onChange={(e) => setTo(Math.max(Number(e.target.value), from))} className="w-full accent-[var(--primary)]" aria-label="Année de fin" />
        </div>
        {!fullRange && (
          <button type="button" onClick={() => { setFrom(minYear); setTo(maxYear); }} className="mt-1 text-xs text-primary hover:underline">
            Toute la période
          </button>
        )}
      </section>

      <section className="space-y-2">
        {rootName && (
          <Toggle checked={lineageOnly} onChange={setLineageOnly} icon={<Crosshair className="size-4" />}>
            Ligne directe de {rootName}
          </Toggle>
        )}
        <Toggle checked={migrations} onChange={setMigrations} icon={<Route className="size-4" />}>
          Trajets naissance → décès
        </Toggle>
      </section>

      <section>
        <SectionTitle>
          Familles
          {selected.size > 0 && (
            <button type="button" onClick={() => setSelected(new Set())} className="font-normal normal-case tracking-normal text-primary hover:underline">
              Toutes
            </button>
          )}
        </SectionTitle>
        <ul className="space-y-0.5">
          {visibleFamilies.map((f) => {
            const on = selected.size === 0 || selected.has(f.name);
            return (
              <li key={f.name}>
                <button
                  type="button"
                  onClick={() => toggleFamily(f.name)}
                  className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted", !on && "opacity-45")}
                >
                  <span className="size-3 shrink-0 rounded-full ring-2 ring-background" style={{ background: colorOf(f.name) }} />
                  <span className="flex-1 truncate font-medium">{f.name === "—" ? "Sans nom" : f.name}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{f.persons}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {families.length > 10 && (
          <button type="button" onClick={() => setShowAllFamilies((v) => !v)} className="mt-1 px-2 text-xs text-primary hover:underline">
            {showAllFamilies ? "Réduire" : `Voir les ${families.length} familles`}
          </button>
        )}
      </section>

      {topPlaces.length > 0 && (
        <section>
          <SectionTitle>Lieux principaux</SectionTitle>
          <ul className="space-y-0.5">
            {topPlaces.map((m) => (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => {
                    setFlyTo({ lat: m.lat, lng: m.lng, nonce: Date.now() });
                    setPanel(false);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
                >
                  <MapPin className="size-3.5 shrink-0" style={{ color: m.color }} />
                  <span className="flex-1 truncate">{m.title}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{m.count}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.unlocated.length > 0 && <GeocodePanel unlocated={data.unlocated} canEdit={canEdit} />}
    </div>
  );

  return (
    <div className="relative flex min-h-0 flex-1">
      <aside className="hidden w-80 shrink-0 overflow-y-auto border-r border-border bg-background lg:block">
        <div className="border-b border-border px-4 py-3">
          <h1 className="font-heading text-lg font-semibold">Carte des familles</h1>
          <p className="text-xs text-muted-foreground">Où les vôtres sont nés, se sont mariés et ont vécu.</p>
        </div>
        {filters}
      </aside>

      <div className="relative min-w-0 flex-1">
        {data.places.length === 0 ? (
          <div className="flex size-full items-center justify-center p-6">
            <div className="max-w-md text-center">
              <Globe2 className="mx-auto size-10 text-muted-foreground" />
              <h2 className="mt-3 font-heading text-xl font-semibold">Aucun lieu localisé</h2>
              <p className="mt-1 text-sm text-muted-foreground">
                Les lieux de naissance, mariage et décès apparaîtront ici une fois leurs coordonnées connues.
              </p>
              {data.unlocated.length > 0 && (
                <div className="mt-4 text-left">
                  <GeocodePanel unlocated={data.unlocated} canEdit={canEdit} />
                </div>
              )}
            </div>
          </div>
        ) : (
          <LeafletMap markers={markers} lines={lines} fitKey={fitKey} flyTo={flyTo} />
        )}

        {data.places.length > 0 && (
          <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2">
            <Button variant="outline" size="sm" className="bg-background/95 shadow-sm backdrop-blur" onClick={() => setFitKey((k) => k + 1)}>
              <Crosshair /> Recentrer
            </Button>
            <Button variant="outline" size="sm" className="bg-background/95 shadow-sm backdrop-blur lg:hidden" onClick={() => setPanel(true)}>
              <SlidersHorizontal /> Filtres
            </Button>
          </div>
        )}
      </div>

      {panel && (
        <div className="fixed inset-0 z-[1000] lg:hidden">
          <button type="button" aria-label="Fermer" className="absolute inset-0 bg-black/40" onClick={() => setPanel(false)} />
          <div className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-2xl bg-background shadow-2xl">
            <div className="sticky top-0 flex items-center justify-between border-b border-border bg-background px-4 py-3">
              <span className="font-heading font-semibold">Filtres</span>
              <button type="button" onClick={() => setPanel(false)} aria-label="Fermer" className="rounded p-1 hover:bg-muted">
                <X className="size-4" />
              </button>
            </div>
            {filters}
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-2 py-2">
      <div className="font-heading text-lg font-semibold tabular-nums leading-tight">{value}</div>
      <div className="text-[11px] text-muted-foreground">{label}</div>
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">{children}</h2>;
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-muted",
      )}
    >
      {children}
    </button>
  );
}

function Toggle({ checked, onChange, icon, children }: { checked: boolean; onChange: (v: boolean) => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-border px-3 py-2 text-sm hover:bg-muted/50">
      <span className="text-muted-foreground">{icon}</span>
      <span className="flex-1">{children}</span>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-4 accent-[var(--primary)]" />
    </label>
  );
}
