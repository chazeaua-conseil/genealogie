import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getOrCreateDefaultTree } from "@/lib/tree";
import { loadTreeGraph } from "@/lib/tree-graph";
import { loadMapData } from "@/lib/map-data";
import { Graph } from "@/lib/tree-layout";
import { MapExplorer, type MapPerson } from "@/components/map/map-explorer";

export const metadata: Metadata = { title: "Carte" };

export default async function MapPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  const tree = await getOrCreateDefaultTree(session.user.id);

  const [graph, data, member] = await Promise.all([
    loadTreeGraph(tree.id),
    loadMapData(tree.id),
    prisma.treeMember.findUnique({
      where: { treeId_userId: { treeId: tree.id, userId: session.user.id } },
      select: { role: true },
    }),
  ]);

  // Direct line of the reference person: him or her and every ancestor.
  const lineage: string[] = [];
  if (tree.rootPersonId) {
    const g = new Graph(graph);
    const seen = new Set<string>();
    const stack = [tree.rootPersonId];
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id) || !g.get(id)) continue;
      seen.add(id);
      const { father, mother } = g.parents(id);
      if (father) stack.push(father);
      if (mother) stack.push(mother);
    }
    lineage.push(...seen);
  }

  const persons: MapPerson[] = graph.persons.map((p) => ({ id: p.id, g: p.g, s: p.s, x: p.x, b: p.b, d: p.d }));
  const root = tree.rootPersonId ? graph.persons.find((p) => p.id === tree.rootPersonId) : null;

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
      <MapExplorer
        data={data}
        persons={persons}
        lineage={lineage}
        rootName={root ? [root.g?.split(" ")[0], root.s].filter(Boolean).join(" ") : null}
        canEdit={member?.role !== "VIEWER"}
      />
    </div>
  );
}
