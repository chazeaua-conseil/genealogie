import { prisma } from "@/lib/prisma";
import { mediaView } from "@/lib/media-view";
import { yearLabel } from "@/lib/dates";
import type { GraphData, GPerson, GFamily } from "@/lib/tree-layout";

/**
 * Whole tree as a compact graph, shipped once to the browser so the
 * interactive tree can re-center, switch views and expand generations
 * without a round trip. ~120 bytes per person: 2 000 persons ≈ 240 kB.
 */
export async function loadTreeGraph(treeId: string): Promise<GraphData> {
  const [persons, families] = await Promise.all([
    prisma.person.findMany({
      where: { treeId },
      select: {
        id: true,
        givenName: true,
        surname: true,
        marriedName: true,
        sex: true,
        isLiving: true,
        events: {
          where: { type: { in: ["BIRTH", "DEATH", "BAPTISM", "BURIAL", "OCCUPATION"] } },
          select: {
            type: true,
            date: true,
            dateQualifier: true,
            description: true,
            place: { select: { name: true } },
          },
        },
        media: {
          where: { kind: "PHOTO" },
          orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
          take: 1,
          select: { id: true, url: true, storageKey: true, hasPreview: true, mimeType: true },
        },
      },
    }),
    prisma.family.findMany({
      where: { treeId },
      select: {
        id: true,
        type: true,
        spouseAId: true,
        spouseBId: true,
        children: { select: { childId: true } },
        events: {
          where: { type: { in: ["MARRIAGE", "DIVORCE"] } },
          select: { type: true, date: true, dateQualifier: true },
        },
      },
    }),
  ]);

  const gp: GPerson[] = persons.map((p) => {
    const birth = p.events.find((e) => e.type === "BIRTH") ?? p.events.find((e) => e.type === "BAPTISM");
    const death = p.events.find((e) => e.type === "DEATH") ?? p.events.find((e) => e.type === "BURIAL");
    const job = p.events.find((e) => e.type === "OCCUPATION" && e.description);
    const photo = p.media[0] ? mediaView(p.media[0]).thumbnailUrl : null;
    return {
      id: p.id,
      g: p.givenName,
      s: p.surname,
      m: p.marriedName,
      x: p.sex === "MALE" ? "M" : p.sex === "FEMALE" ? "F" : "U",
      l: p.isLiving,
      b: yearLabel(birth),
      d: yearLabel(death),
      bp: birth?.place?.name ?? null,
      dp: death?.place?.name ?? null,
      o: job?.description ?? null,
      ph: photo,
    };
  });

  const gf: GFamily[] = families.map((f) => ({
    id: f.id,
    a: f.spouseAId,
    b: f.spouseBId,
    c: f.children.map((c) => c.childId),
    my: yearLabel(f.events.find((e) => e.type === "MARRIAGE")),
    dv: f.events.some((e) => e.type === "DIVORCE"),
  }));

  return { persons: gp, families: gf };
}
