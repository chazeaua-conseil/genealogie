"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/auth";
import { rm } from "node:fs/promises";
import path from "node:path";
import { prisma } from "@/lib/prisma";
import { MEDIA_DIR } from "@/lib/media-storage";
import { CURRENT_TREE_COOKIE, getOrCreateDefaultTree } from "@/lib/tree";

async function requireUserId() {
  const session = await auth();
  if (!session?.user?.id) redirect("/");
  return session.user.id;
}

async function setCurrentTreeCookie(treeId: string) {
  (await cookies()).set(CURRENT_TREE_COOKIE, treeId, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
}

/** Switches the working tree, then lands on its dashboard. */
export async function switchTree(treeId: string, redirectTo = "/") {
  const userId = await requireUserId();
  const member = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  });
  if (!member) throw new Error("Arbre introuvable.");
  await setCurrentTreeCookie(treeId);
  revalidatePath("/", "layout");
  redirect(redirectTo);
}

const TreeInput = z.object({
  name: z.string().trim().min(1, "Le nom est obligatoire.").max(120),
  description: z
    .string()
    .trim()
    .max(500)
    .transform((s) => s || null),
});

export async function createTree(formData: FormData) {
  const userId = await requireUserId();
  const data = TreeInput.parse({
    name: formData.get("name") ?? "",
    description: formData.get("description") ?? "",
  });
  const tree = await prisma.tree.create({
    data: { ...data, members: { create: { userId, role: "OWNER" } } },
  });
  await setCurrentTreeCookie(tree.id);
  revalidatePath("/", "layout");
  redirect("/");
}

async function requireOwner(treeId: string) {
  const userId = await requireUserId();
  const member = await prisma.treeMember.findUnique({
    where: { treeId_userId: { treeId, userId } },
  });
  if (!member || member.role !== "OWNER") {
    throw new Error("Seul le propriétaire de l'arbre peut faire cela.");
  }
  return userId;
}

export async function updateTree(treeId: string, formData: FormData) {
  await requireOwner(treeId);
  const data = TreeInput.parse({
    name: formData.get("name") ?? "",
    description: formData.get("description") ?? "",
  });
  await prisma.tree.update({ where: { id: treeId }, data });
  revalidatePath("/", "layout");
}

export async function deleteTree(treeId: string, confirmName: string) {
  await requireOwner(treeId);
  const tree = await prisma.tree.findUniqueOrThrow({ where: { id: treeId } });
  if (confirmName.trim() !== tree.name) {
    throw new Error("Le nom saisi ne correspond pas.");
  }
  await prisma.tree.delete({ where: { id: treeId } });
  // Uploaded files live in one folder per tree.
  await rm(path.join(MEDIA_DIR, treeId), { recursive: true, force: true });
  (await cookies()).delete(CURRENT_TREE_COOKIE);
  revalidatePath("/", "layout");
  redirect("/trees");
}

/** Marks a person as the tree's reference person (« moi »). */
export async function setRootPerson(personId: string) {
  const userId = await requireUserId();
  const tree = await getOrCreateDefaultTree(userId);
  const person = await prisma.person.findFirst({
    where: { id: personId, treeId: tree.id },
    select: { id: true },
  });
  if (!person) throw new Error("Personne introuvable dans cet arbre.");
  await prisma.tree.update({
    where: { id: tree.id },
    data: { rootPersonId: person.id },
  });
  revalidatePath("/", "layout");
}
