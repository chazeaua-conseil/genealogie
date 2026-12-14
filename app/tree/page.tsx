import Link from "next/link";
import { redirect } from "next/navigation";
import { UserPlus } from "lucide-react";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getOrCreateDefaultTree } from "@/lib/tree";
import { loadTreeGraph } from "@/lib/tree-graph";
import { TreeViewer } from "@/components/tree/tree-viewer";

export const metadata: Metadata = { title: "Arbre" };

const VIEWS = ["family", "ancestors", "descendants", "fan"] as const;

export default async function TreePage({
  searchParams,
}: {
  searchParams: Promise<{ person?: string; view?: string }>;
}) {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  const tree = await getOrCreateDefaultTree(session.user.id);
  const { person, view } = await searchParams;

  const [data, member] = await Promise.all([
    loadTreeGraph(tree.id),
    prisma.treeMember.findUnique({
      where: { treeId_userId: { treeId: tree.id, userId: session.user.id } },
      select: { role: true },
    }),
  ]);

  if (data.persons.length === 0) {
    return (
      <div className="page flex flex-1 items-center justify-center">
        <div className="max-w-md text-center">
          <h1 className="font-heading text-2xl font-semibold">Votre arbre est vide</h1>
          <p className="mt-2 text-muted-foreground">
            Commencez par vous ajouter, puis vos parents et grands-parents : l&apos;arbre se dessinera au fil de la saisie.
          </p>
          <Link
            href="/persons/new"
            className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <UserPlus className="size-4" /> Ajouter la première personne
          </Link>
        </div>
      </div>
    );
  }

  const ids = new Set(data.persons.map((p) => p.id));
  const focus =
    (person && ids.has(person) && person) ||
    (tree.rootPersonId && ids.has(tree.rootPersonId) && tree.rootPersonId) ||
    data.persons[0].id;
  const mode = VIEWS.find((v) => v === view) ?? "family";

  return (
    <div className="flex h-[calc(100dvh-3.5rem)] flex-col">
      <TreeViewer
        data={data}
        initialFocus={focus}
        initialMode={mode}
        rootId={tree.rootPersonId}
        canEdit={member?.role !== "VIEWER"}
      />
    </div>
  );
}
