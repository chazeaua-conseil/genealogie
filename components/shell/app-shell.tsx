import { signOut } from "@/auth";
import { prisma } from "@/lib/prisma";
import { getOrCreateDefaultTree, listUserTrees } from "@/lib/tree";
import { ShellFrame } from "./shell-frame";

/**
 * Signed-in chrome: sidebar navigation, tree switcher, global search and
 * user menu around the page. Loaded once per navigation by the root layout.
 */
export async function AppShell({
  user,
  children,
}: {
  user: { id: string; name?: string | null; email?: string | null; image?: string | null };
  children: React.ReactNode;
}) {
  const current = await getOrCreateDefaultTree(user.id);
  const [trees, rootPerson] = await Promise.all([
    listUserTrees(user.id),
    current.rootPersonId
      ? prisma.person.findFirst({
          where: { id: current.rootPersonId, treeId: current.id },
          select: { id: true, givenName: true, surname: true },
        })
      : null,
  ]);

  async function logout() {
    "use server";
    await signOut({ redirectTo: "/" });
  }

  return (
    <ShellFrame
      user={{ name: user.name ?? null, email: user.email ?? null, image: user.image ?? null }}
      trees={trees.map((t) => ({
        id: t.id,
        name: t.name,
        persons: t._count.persons,
        role: t.role,
      }))}
      currentTreeId={current.id}
      rootPersonId={rootPerson?.id ?? null}
      logout={logout}
    >
      {children}
    </ShellFrame>
  );
}
