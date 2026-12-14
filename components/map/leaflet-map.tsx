"use client";

import "leaflet/dist/leaflet.css";
import { useEffect } from "react";
import Link from "next/link";
import { CircleMarker, MapContainer, Polyline, Popup, TileLayer, Tooltip, ZoomControl, useMap } from "react-leaflet";
import type { LatLngBoundsExpression, LatLngTuple } from "leaflet";

export type MarkerGroup = { label: string; entries: Array<{ id: string; name: string; year: number | null }> };
export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  radius: number;
  color: string;
  title: string;
  subtitle: string | null;
  count: number;
  groups: MarkerGroup[];
};
export type MapLine = { key: string; from: LatLngTuple; to: LatLngTuple; color: string; label: string };
export type FlyTarget = { lat: number; lng: number; nonce: number } | null;

/** Gentle arc between two points, so overlapping journeys stay readable. */
function arc(from: LatLngTuple, to: LatLngTuple): LatLngTuple[] {
  const [y1, x1] = from;
  const [y2, x2] = to;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const cx = mx - dy * 0.2;
  const cy = my + dx * 0.2;
  const pts: LatLngTuple[] = [];
  for (let i = 0; i <= 20; i++) {
    const t = i / 20;
    const x = (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * cx + t * t * x2;
    const y = (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * cy + t * t * y2;
    pts.push([y, x]);
  }
  return pts;
}

function FitBounds({ markers, fitKey }: { markers: MapMarker[]; fitKey: number }) {
  const map = useMap();
  useEffect(() => {
    if (!markers.length) return;
    if (markers.length === 1) {
      map.setView([markers[0].lat, markers[0].lng], 9);
      return;
    }
    const bounds: LatLngBoundsExpression = markers.map((m) => [m.lat, m.lng] as LatLngTuple);
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 10 });
    // Only on explicit refits, not on every filter change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, map]);
  return null;
}

function FlyTo({ target }: { target: FlyTarget }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 10), { duration: 0.8 });
  }, [target, map]);
  return null;
}

export default function LeafletMap({
  markers,
  lines,
  fitKey,
  flyTo,
}: {
  markers: MapMarker[];
  lines: MapLine[];
  fitKey: number;
  flyTo: FlyTarget;
}) {
  return (
    <MapContainer center={[46.6, 2.5]} zoom={5} minZoom={2} worldCopyJump className="family-map size-full" zoomControl={false} attributionControl>
      {/* Standard OSM tiles (no key; fine for a family site's traffic),
          desaturated in globals.css (.family-map) so the markers stand out. */}
      <TileLayer
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        maxZoom={19}
      />
      <ZoomControl position="bottomright" />
      <FitBounds markers={markers} fitKey={fitKey} />
      <FlyTo target={flyTo} />
      {lines.map((l) => (
        <Polyline key={l.key} positions={arc(l.from, l.to)} pathOptions={{ color: l.color, weight: 1.6, opacity: 0.55 }}>
          <Tooltip sticky>{l.label}</Tooltip>
        </Polyline>
      ))}
      {markers.map((m) => (
        <CircleMarker
          key={m.id}
          center={[m.lat, m.lng]}
          radius={m.radius}
          pathOptions={{ color: "#fff", weight: 1.5, fillColor: m.color, fillOpacity: 0.85 }}
        >
          <Tooltip direction="top" offset={[0, -m.radius]}>
            <strong>{m.title}</strong> · {m.count} événement{m.count > 1 ? "s" : ""}
          </Tooltip>
          <Popup maxWidth={320} minWidth={220}>
            <div className="max-h-72 overflow-y-auto pr-1 font-sans">
              <div className="text-sm font-semibold text-foreground">{m.title}</div>
              {m.subtitle && <div className="text-xs text-muted-foreground">{m.subtitle}</div>}
              {m.groups.map((g) => (
                <div key={g.label} className="mt-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {g.label} ({g.entries.length})
                  </div>
                  <ul className="mt-0.5 space-y-0.5">
                    {g.entries.slice(0, 25).map((e, i) => (
                      <li key={`${e.id}-${i}`} className="flex justify-between gap-3 text-xs">
                        <Link href={`/persons/${e.id}`} className="truncate !text-primary hover:underline">
                          {e.name}
                        </Link>
                        <span className="shrink-0 tabular-nums text-muted-foreground">{e.year ?? ""}</span>
                      </li>
                    ))}
                    {g.entries.length > 25 && <li className="text-xs text-muted-foreground">et {g.entries.length - 25} autres…</li>}
                  </ul>
                </div>
              ))}
            </div>
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
