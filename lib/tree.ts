import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";

/** Cookie holding the tree the user is currently working on. */
export const CURRENT_TREE_COOKIE = "gc-tree";

/**
 * Returns the user's working tree, creating one if they belong to none.
 *
 * A user can end up with several memberships: an empty tree auto-created on
 * their first visit (before anyone invited them), plus the shared family tree
 * they were later invited to. Picking the oldest membership would strand them
 * on their empty tree forever, so rank the candidates instead:
 *   1. most persons recorded — the tree actually being worked on
 *   2. most members — a shared tree beats a solo leftover, even when empty
 *   3. oldest membership — stable tie-break
 *
 * Used only when no tree was explicitly picked in the switcher (cookie).
 */
export async function getOrCreateDefaultTree(userId: string) {
  // The tree picked in the switcher wins, as long as the user still belongs
  // to it. Every page and action goes through here, so the whole app follows
  // the switcher without knowing about it.
  const chosen = (await cookies()).get(CURRENT_TREE_COOKIE)?.value;
  if (chosen) {
    const tree = await prisma.tree.findFirst({
      where: { id: chosen, members: { some: { userId } } },
    });
    if (tree) return tree;
  }

  const memberships = await prisma.treeMember.findMany({
    where: { userId },
    select: {
      createdAt: true,
      tree: {
        select: {
          id: true,
          _count: { select: { persons: true, members: true } },
        },
      },
    },
  });

  if (memberships.length > 0) {
    const best = memberships.reduce((a, b) => (compare(b, a) > 0 ? b : a));
    return prisma.tree.findUniqueOrThrow({ where: { id: best.tree.id } });
  }

  return prisma.tree.create({
    data: {
      name: "Mon arbre",
      description: "Arbre créé automatiquement à la première connexion.",
      members: {
        create: { userId, role: "OWNER" },
      },
    },
  });
}

type Candidate = {
  createdAt: Date;
  tree: { _count: { persons: number; members: number } };
};

/** Positive when `a` is the better default tree. */
function compare(a: Candidate, b: Candidate) {
  return (
    a.tree._count.persons - b.tree._count.persons ||
    a.tree._count.members - b.tree._count.members ||
    b.createdAt.getTime() - a.createdAt.getTime()
  );
}

/** Trees the user belongs to, with their role and a few counters. */
export async function listUserTrees(userId: string) {
  const memberships = await prisma.treeMember.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: {
      role: true,
      tree: {
        select: {
          id: true,
          name: true,
          description: true,
          rootPersonId: true,
          updatedAt: true,
          _count: { select: { persons: true, members: true, media: true } },
        },
      },
    },
  });
  return memberships.map((m) => ({ ...m.tree, role: m.role }));
}

export type UserTree = Awaited<ReturnType<typeof listUserTrees>>[number];
