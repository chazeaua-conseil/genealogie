import { prisma } from "@/lib/prisma";
import { formatDate } from "@/lib/dates";
import { Graph } from "@/lib/tree-layout";
import { loadTreeGraph } from "@/lib/tree-graph";

export type Anniversary = {
  key: string;
  day: number | null;
  kind: "BIRTH" | "DEATH" | "MARRIAGE";
  label: string;
  dateLabel: string;
  years: number;
  personId: string;
};

export type ResearchLead = {
  personId: string;
  name: string;
  years: string;
  missing: "father" | "mother" | "both";
  generation: number;
};

/** Everything the dashboard shows, in one round of queries. */
export async function loadDashboard(treeId: string, rootPersonId: string | null) {
  const now = new Date();
  const month = now.getUTCMonth();

  const [graphData, unions, places, media, sources, recent, surnameGroups, events, withBirth] = await Promise.all([
    loadTreeGraph(treeId),
    prisma.family.count({ where: { treeId, spouseAId: { not: null }, spouseBId: { not: null } } }),
    prisma.place.count({ where: { treeId, events: { some: {} } } }),
    prisma.media.count({ where: { treeId } }),
    prisma.source.count({ where: { treeId } }),
    prisma.person.findMany({
      where: { treeId },
      orderBy: { updatedAt: "desc" },
      take: 6,
      select: { id: true, givenName: true, surname: true, sex: true, updatedAt: true },
    }),
    prisma.person.groupBy({
      by: ["surname"],
      where: { treeId, surname: { not: null } },
      _count: { _all: true },
      orderBy: { _count: { surname: "desc" } },
      take: 8,
    }),
    prisma.event.findMany({
      where: { treeId, type: { in: ["BIRTH", "DEATH", "MARRIAGE"] }, date: { not: null }, datePrecision: { not: "YEAR" } },
      select: {
        id: true,
        type: true,
        date: true,
        dateQualifier: true,
        datePrecision: true,
        person: { select: { id: true, givenName: true, surname: true } },
        family: {
          select: {
            spouseA: { select: { id: true, givenName: true, surname: true } },
            spouseB: { select: { id: true, givenName: true, surname: true } },
          },
        },
      },
    }),
    prisma.person.count({ where: { treeId, events: { some: { type: { in: ["BIRTH", "BAPTISM"] }, date: { not: null } } } } }),
  ]);

  const graph = new Graph(graphData);
  const persons = graphData.persons.length;

  // Earliest birth year in the tree.
  let oldest: { id: string; year: number } | null = null;
  for (const p of graphData.persons) {
    const y = p.b ? Number.parseInt(p.b.replace(/[^0-9]/g, ""), 10) : NaN;
    if (!Number.isNaN(y) && (!oldest || y < oldest.year)) oldest = { id: p.id, year: y };
  }

  const name = (p: { givenName: string | null; surname: string | null } | null) =>
    p ? [p.givenName, p.surname].filter(Boolean).join(" ") || "(sans nom)" : "?";

  const anniversaries: Anniversary[] = events
    .filter((e) => e.date && e.date.getUTCMonth() === month && e.dateQualifier === "EXACT")
    .map((e) => {
      const d = e.date!;
      const who =
        e.type === "MARRIAGE"
          ? `${name(e.family?.spouseA ?? null)} & ${name(e.family?.spouseB ?? null)}`
          : name(e.person);
      return {
        key: e.id,
        day: e.datePrecision === "DAY" ? d.getUTCDate() : null,
        kind: e.type as Anniversary["kind"],
        label: who,
        dateLabel: formatDate({ date: d, datePrecision: e.datePrecision, dateQualifier: "EXACT" }) ?? "",
        years: now.getUTCFullYear() - d.getUTCFullYear(),
        personId: e.person?.id ?? e.family?.spouseA?.id ?? e.family?.spouseB?.id ?? "",
      };
    })
    .filter((a) => a.personId)
    .sort((a, b) => (a.day ?? 32) - (b.day ?? 32))
    .slice(0, 8);

  // Research leads: ancestors of the root with a missing parent, nearest first.
  const leads: ResearchLead[] = [];
  let generations = 0;
  if (rootPersonId && graph.get(rootPersonId)) {
    generations = graph.ancestorDepth(rootPersonId) + 1;
    const queue: Array<{ id: string; gen: number }> = [{ id: rootPersonId, gen: 0 }];
    const seen = new Set<string>();
    while (queue.length && leads.length < 6) {
      const { id, gen } = queue.shift()!;
      if (seen.has(id)) continue;
      seen.add(id);
      const { father, mother } = graph.parents(id);
      const p = graph.get(id)!;
      if (gen > 0 && (!father || !mother)) {
        leads.push({
          personId: id,
          name: [p.g, p.s].filter(Boolean).join(" ") || "(sans nom)",
          years: `${p.b ?? "?"}${p.l ? "" : ` – ${p.d ?? "?"}`}`,
          missing: !father && !mother ? "both" : !father ? "father" : "mother",
          generation: gen,
        });
      }
      if (father) queue.push({ id: father, gen: gen + 1 });
      if (mother) queue.push({ id: mother, gen: gen + 1 });
    }
  }

  const root = rootPersonId ? graph.get(rootPersonId) ?? null : null;

  return {
    stats: { persons, unions, places, media, sources, generations, oldestYear: oldest?.year ?? null },
    completeness: persons ? Math.round((withBirth / persons) * 100) : 0,
    recent,
    surnames: surnameGroups.map((g) => ({ surname: g.surname!, count: g._count._all })),
    anniversaries,
    leads,
    root: root
      ? {
          id: root.id,
          name: [root.g, root.s].filter(Boolean).join(" "),
          given: root.g,
          surname: root.s,
          sex: root.x,
          years: root.b || root.d ? `${root.b ?? "?"}${root.l ? "" : ` – ${root.d ?? "?"}`}` : "",
          place: root.bp,
          parents: graph.parents(root.id),
          children: graph.unions(root.id).reduce((n, u) => n + u.family.c.length, 0),
        }
      : null,
  };
}
