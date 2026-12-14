import Link from "next/link";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getOrCreateDefaultTree } from "@/lib/tree";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Patronymes" };

type Stat = { surname: string; count: number; men: number; women: number; from: number | null; to: number | null; places: Map<string, number> };

/** Index of surnames, Geneanet-style: count, period covered, main places. */
export default async function SurnamesPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  const tree = await getOrCreateDefaultTree(session.user.id);

  const persons = await prisma.person.findMany({
    where: { treeId: tree.id },
    select: {
      surname: true,
      sex: true,
      events: {
        where: { type: { in: ["BIRTH", "BAPTISM", "DEATH"] } },
        select: { type: true, date: true, place: { select: { name: true } } },
      },
    },
  });

  const stats = new Map<string, Stat>();
  for (const p of persons) {
    const key = (p.surname?.trim() || "").toUpperCase();
    if (!key) continue;
    const s = stats.get(key) ?? { surname: key, count: 0, men: 0, women: 0, from: null, to: null, places: new Map() };
    s.count++;
    if (p.sex === "MALE") s.men++;
    if (p.sex === "FEMALE") s.women++;
    for (const e of p.events) {
      const y = e.date?.getUTCFullYear();
      if (y) {
        s.from = s.from === null ? y : Math.min(s.from, y);
        s.to = s.to === null ? y : Math.max(s.to, y);
      }
      if (e.place && e.type !== "DEATH") s.places.set(e.place.name, (s.places.get(e.place.name) ?? 0) + 1);
    }
    stats.set(key, s);
  }

  const list = [...stats.values()].sort((a, b) => a.surname.localeCompare(b.surname, "fr"));
  const letters = [...new Set(list.map((s) => s.surname.normalize("NFD")[0]))].sort();
  const byLetter = new Map<string, Stat[]>();
  for (const s of list) {
    const l = s.surname.normalize("NFD")[0];
    byLetter.set(l, [...(byLetter.get(l) ?? []), s]);
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow={tree.name}
        title="Patronymes"
        description={`${list.length} noms de famille, ${persons.length} personnes. Cliquez sur un nom pour voir toutes les personnes qui le portent.`}
      />

      <nav className="sticky top-14 z-10 -mx-1 mb-6 flex flex-wrap gap-1 bg-background/90 px-1 py-2 backdrop-blur" aria-label="Index alphabétique">
        {letters.map((l) => (
          <a key={l} href={`#lettre-${l}`} className="inline-flex size-8 items-center justify-center rounded-lg border border-border text-sm font-medium hover:border-primary hover:text-primary">
            {l}
          </a>
        ))}
      </nav>

      <div className="space-y-8">
        {[...byLetter.entries()].map(([letter, items]) => (
          <section key={letter} id={`lettre-${letter}`} className="scroll-mt-28">
            <h2 className="mb-3 font-heading text-2xl font-semibold text-primary">{letter}</h2>
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {items.map((s) => {
                const topPlaces = [...s.places.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);
                return (
                  <li key={s.surname}>
                    <Link href={`/persons?q=${encodeURIComponent(s.surname)}`} className="surface-card group block p-4 transition-colors hover:border-primary/40">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-heading text-lg font-semibold tracking-wide group-hover:text-primary">{s.surname}</span>
                        <span className="text-sm tabular-nums text-muted-foreground">
                          {s.count} pers.
                        </span>
                      </div>
                      <div className="mt-1 text-sm text-muted-foreground">
                        {s.from !== null ? (s.from === s.to ? `${s.from}` : `${s.from} – ${s.to}`) : "Période inconnue"}
                        <span className="mx-1.5">·</span>
                        <span className="text-male">{s.men} H</span> / <span className="text-female">{s.women} F</span>
                      </div>
                      {topPlaces.length > 0 && <div className="mt-2 truncate text-xs text-muted-foreground">{topPlaces.join(", ")}</div>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
