import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { getOrCreateDefaultTree, listUserTrees } from "@/lib/tree";
import { PageHeader } from "@/components/page-header";
import { TreesManager } from "./trees-manager";

export const metadata: Metadata = { title: "Mes arbres" };

export default async function TreesPage({ searchParams }: { searchParams: Promise<{ new?: string }> }) {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  const [current, trees] = await Promise.all([getOrCreateDefaultTree(session.user.id), listUserTrees(session.user.id)]);
  const { new: openNew } = await searchParams;

  return (
    <div className="page">
      <PageHeader
        title="Mes arbres"
        description="Une même famille peut être étudiée dans plusieurs arbres : branche paternelle, maternelle, belle-famille… Chaque arbre a ses propres personnes et ses propres membres."
      />
      <TreesManager
        currentId={current.id}
        openNew={openNew === "1"}
        trees={trees.map((t) => ({
          id: t.id,
          name: t.name,
          description: t.description,
          role: t.role,
          persons: t._count.persons,
          members: t._count.members,
          media: t._count.media,
          updatedAt: t.updatedAt.toISOString(),
        }))}
      />
    </div>
  );
}
