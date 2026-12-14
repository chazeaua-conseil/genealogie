import { prisma } from "@/lib/prisma";

export type MapPlace = { id: string; n: string; d: string | null; c: string | null; lat: number; lng: number };
export type MapEvent = {
  /** place id */
  p: string;
  /** event type */
  t: string;
  /** year, when known */
  y: number | null;
  /** persons concerned (both spouses for a marriage) */
  w: string[];
};
export type UnlocatedPlace = { id: string; name: string; department: string | null; country: string | null; uses: number };
export type MapData = { places: MapPlace[]; events: MapEvent[]; unlocated: UnlocatedPlace[] };

/** Every event of the tree that has a place, plus the places the map cannot show yet. */
export async function loadMapData(treeId: string): Promise<MapData> {
  const [places, events] = await Promise.all([
    prisma.place.findMany({
      where: { treeId },
      select: { id: true, name: true, department: true, country: true, latitude: true, longitude: true, _count: { select: { events: true } } },
    }),
    prisma.event.findMany({
      where: { treeId, placeId: { not: null } },
      select: {
        type: true,
        date: true,
        placeId: true,
        personId: true,
        family: { select: { spouseAId: true, spouseBId: true } },
      },
    }),
  ]);

  const located = places.filter((p) => p.latitude !== null && p.longitude !== null);
  return {
    places: located.map((p) => ({ id: p.id, n: p.name, d: p.department, c: p.country, lat: p.latitude!, lng: p.longitude! })),
    events: events.map((e) => ({
      p: e.placeId!,
      t: e.type,
      y: e.date ? e.date.getUTCFullYear() : null,
      w: e.personId ? [e.personId] : [e.family?.spouseAId, e.family?.spouseBId].filter((x): x is string => !!x),
    })),
    unlocated: places
      .filter((p) => p.latitude === null || p.longitude === null)
      .map((p) => ({ id: p.id, name: p.name, department: p.department, country: p.country, uses: p._count.events }))
      .sort((a, b) => b.uses - a.uses || a.name.localeCompare(b.name, "fr")),
  };
}
