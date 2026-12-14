"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { geocodePlace } from "@/lib/geocode";

async function editableTreeIds() {
  const session = await auth();
  if (!session?.user?.id) return [];
  const members = await prisma.treeMember.findMany({
    where: { userId: session.user.id, role: { in: ["OWNER", "EDITOR"] } },
    select: { treeId: true },
  });
  return members.map((m) => m.treeId);
}

export type GeocodeResult = { id: string; ok: boolean };

/**
 * Locates up to 10 places per call; the page calls it in a loop to show
 * progress. Places that cannot be found stay without coordinates and are
 * listed for a manual search.
 */
export async function geocodePlaces(ids: string[]): Promise<GeocodeResult[]> {
  const trees = await editableTreeIds();
  if (!trees.length) return [];
  const places = await prisma.place.findMany({
    where: { id: { in: ids.slice(0, 10) }, treeId: { in: trees }, latitude: null },
    select: { id: true, name: true, department: true, region: true, country: true },
  });
  const results: GeocodeResult[] = [];
  for (const p of places) {
    const hit = await geocodePlace(p);
    if (!hit) {
      results.push({ id: p.id, ok: false });
      continue;
    }
    await prisma.place.update({
      where: { id: p.id },
      data: {
        latitude: hit.latitude,
        longitude: hit.longitude,
        department: p.department ?? hit.department,
        region: p.region ?? hit.region,
        country: p.country ?? hit.country,
      },
    });
    results.push({ id: p.id, ok: true });
  }
  revalidatePath("/map");
  return results;
}

const Location = z.object({
  placeId: z.string().min(1),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  department: z.string().max(120).nullable(),
  region: z.string().max(120).nullable(),
  country: z.string().max(120).nullable(),
});

/** Sets a place's coordinates from a suggestion picked by hand. */
export async function setPlaceLocation(input: z.input<typeof Location>) {
  const data = Location.parse(input);
  const trees = await editableTreeIds();
  const place = await prisma.place.findFirst({ where: { id: data.placeId, treeId: { in: trees } } });
  if (!place) return { ok: false };
  await prisma.place.update({
    where: { id: place.id },
    data: {
      latitude: data.latitude,
      longitude: data.longitude,
      department: place.department ?? data.department,
      region: place.region ?? data.region,
      country: place.country ?? data.country,
    },
  });
  revalidatePath("/map");
  return { ok: true };
}
