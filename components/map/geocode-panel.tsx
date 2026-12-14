"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MapPinOff, Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { UnlocatedPlace } from "@/lib/map-data";
import { geocodePlaces, setPlaceLocation } from "@/app/map/actions";

type Suggestion = {
  displayName: string;
  department: string | null;
  region: string | null;
  country: string | null;
  latitude: number;
  longitude: number;
};

/**
 * Places the map cannot show yet. Editors can locate them all in one go
 * (batches of ten, with progress) and fix the leftovers by hand by picking
 * the right match in a search.
 */
export function GeocodePanel({ unlocated, canEdit }: { unlocated: UnlocatedPlace[]; canEdit: boolean }) {
  const router = useRouter();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [summary, setSummary] = useState<string | null>(null);
  const [searching, setSearching] = useState<string | null>(null);

  const todo = unlocated.filter((p) => !failed.has(p.id));

  const run = async () => {
    setRunning(true);
    setSummary(null);
    let ok = 0;
    const ko = new Set(failed);
    const ids = todo.map((p) => p.id);
    for (let i = 0; i < ids.length; i += 10) {
      const res = await geocodePlaces(ids.slice(i, i + 10));
      for (const r of res) (r.ok ? ok++ : ko.add(r.id));
      setProgress(Math.min(ids.length, i + 10) / ids.length);
    }
    setFailed(ko);
    setRunning(false);
    setProgress(0);
    setSummary(`${ok} lieu${ok > 1 ? "x" : ""} localisé${ok > 1 ? "s" : ""}${ko.size ? `, ${ko.size} à préciser à la main` : ""}.`);
    router.refresh();
  };

  return (
    <section className="rounded-xl border border-amber-300/60 bg-amber-50/60 p-3 dark:border-amber-500/30 dark:bg-amber-500/5">
      <div className="flex items-start gap-2">
        <MapPinOff className="mt-0.5 size-4 shrink-0 text-amber-600" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">
            {unlocated.length} lieu{unlocated.length > 1 ? "x" : ""} sans coordonnées
          </div>
          <p className="text-xs text-muted-foreground">Ils n&apos;apparaissent pas encore sur la carte.</p>
        </div>
      </div>

      {canEdit && todo.length > 0 && (
        <Button size="sm" className="mt-3 w-full" onClick={run} disabled={running}>
          {running ? <Loader2 className="animate-spin" /> : <Sparkles />}
          {running ? `Localisation… ${Math.round(progress * 100)} %` : "Localiser automatiquement"}
        </Button>
      )}
      {summary && <p className="mt-2 text-xs text-muted-foreground">{summary}</p>}

      <ul className="mt-3 max-h-64 space-y-1 overflow-y-auto">
        {unlocated.map((p) => (
          <li key={p.id} className="rounded-lg bg-background/80 px-2 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">
                <span className="font-medium">{p.name}</span>
                {(p.department || p.country) && <span className="text-muted-foreground"> · {[p.department, p.country].filter(Boolean).join(", ")}</span>}
              </span>
              {failed.has(p.id) && <span className="shrink-0 text-amber-700">introuvable</span>}
              {canEdit && (
                <button type="button" onClick={() => setSearching(searching === p.id ? null : p.id)} className="shrink-0 rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Chercher ${p.name}`}>
                  <Search className="size-3.5" />
                </button>
              )}
            </div>
            {searching === p.id && (
              <ManualSearch
                place={p}
                onDone={() => {
                  setSearching(null);
                  router.refresh();
                }}
              />
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function ManualSearch({ place, onDone }: { place: UnlocatedPlace; onDone: () => void }) {
  const [q, setQ] = useState([place.name, place.department, place.country].filter(Boolean).join(", "));
  const [results, setResults] = useState<Suggestion[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const search = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/places/search?q=${encodeURIComponent(q)}`);
      setResults(res.ok ? ((await res.json()) as Suggestion[]) : []);
    } catch {
      setResults([]);
    }
    setLoading(false);
  };

  const pick = async (s: Suggestion) => {
    setSaving(true);
    await setPlaceLocation({
      placeId: place.id,
      latitude: s.latitude,
      longitude: s.longitude,
      department: s.department,
      region: s.region,
      country: s.country,
    });
    onDone();
  };

  return (
    <div className="mt-2 space-y-1.5">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
        className="flex gap-1.5"
      >
        <Input value={q} onChange={(e) => setQ(e.target.value)} className="h-8 text-xs" autoFocus />
        <Button type="submit" size="sm" variant="outline" disabled={loading || q.trim().length < 2}>
          {loading ? <Loader2 className="animate-spin" /> : "Chercher"}
        </Button>
      </form>
      {results && results.length === 0 && <p className="text-muted-foreground">Aucun résultat. Essayez sans le département, ou avec le nom actuel de la commune.</p>}
      {results && results.length > 0 && (
        <ul className="space-y-0.5">
          {results.map((s, i) => (
            <li key={i}>
              <button type="button" disabled={saving} onClick={() => pick(s)} className="w-full rounded-md px-2 py-1 text-left hover:bg-muted disabled:opacity-50">
                {s.displayName}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
