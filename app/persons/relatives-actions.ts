"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import {
  EMPTY_EVENT_INPUT,
  attachAsParent,
  attachExistingChildren,
  linkAsSibling,
  readEvent,
  readPersonCore,
  upsertEvent,
  upsertFamilyEvent,
  EventInputSchema,
} from "./_lib/form";

export type QuickAddResult = { ok: true; personId: string } | { ok: false; error: string };

const Relation = z.enum(["father", "mother", "spouse", "child", "sibling"]);

function readMarriage(formData: FormData) {
  const get = (k: string) => formData.get(`marriage.${k}`) ?? "";
  return EventInputSchema.parse({
    date: get("date"),
    placeText: get("placeText"),
    placeName: get("placeName"),
    placeDepartment: get("placeDepartment"),
    placeRegion: get("placeRegion"),
    placeCountry: get("placeCountry"),
    placeCountryCode: get("placeCountryCode"),
    placeLatitude: get("placeLatitude"),
    placeLongitude: get("placeLongitude"),
  });
}

/**
 * Adds a relative to `anchorId` in one step, from the tree or the fiche:
 * either a brand-new person (identity + birth / death) or an existing one
 * picked in the tree. Returns instead of redirecting, so the caller can stay
 * where it is and just refresh.
 */
export async function quickAddRelative(formData: FormData): Promise<QuickAddResult> {
  const session = await auth();
  if (!session?.user?.id) return { ok: false, error: "Session expirée, reconnecte-toi." };
  const userId = session.user.id;

  const anchorId = String(formData.get("anchorId") ?? "");
  const relationParsed = Relation.safeParse(formData.get("relation"));
  if (!relationParsed.success) return { ok: false, error: "Lien de parenté inconnu." };
  const relation = relationParsed.data;

  const anchor = await prisma.person.findFirst({
    where: { id: anchorId, tree: { members: { some: { userId, role: { in: ["OWNER", "EDITOR"] } } } } },
  });
  if (!anchor) return { ok: false, error: "Personne introuvable, ou droits insuffisants." };
  const treeId = anchor.treeId;

  // Refuse up front what would fail after creating the person.
  if (relation === "father" || relation === "mother") {
    const fc = await prisma.familyChild.findFirst({ where: { childId: anchor.id }, include: { family: true } });
    if (fc?.family.spouseAId && fc.family.spouseBId) {
      return { ok: false, error: "Cette personne a déjà deux parents. Modifie sa filiation depuis sa fiche." };
    }
  }

  const existingId = String(formData.get("existingId") ?? "").trim();
  let targetId: string;

  try {
    if (existingId) {
      const existing = await prisma.person.findFirst({ where: { id: existingId, treeId } });
      if (!existing) return { ok: false, error: "Personne existante introuvable dans cet arbre." };
      if (existing.id === anchor.id) return { ok: false, error: "On ne peut pas lier une personne à elle-même." };
      targetId = existing.id;
    } else {
      const core = readPersonCore(formData);
      if (core.givenName === null && core.surname === null) {
        return { ok: false, error: "Indique au moins un prénom ou un nom." };
      }
      const created = await prisma.person.create({
        data: { treeId, ...core, createdById: userId, updatedById: userId },
      });
      targetId = created.id;
      await upsertEvent(targetId, treeId, userId, "BIRTH", readEvent("birth", formData));
      await upsertEvent(targetId, treeId, userId, "DEATH", core.isLiving ? EMPTY_EVENT_INPUT : readEvent("death", formData));
    }

    switch (relation) {
      case "father":
      case "mother": {
        const r = await attachAsParent(targetId, anchor.id, treeId, userId);
        if (r === "slots-full") return { ok: false, error: "Les deux parents sont déjà renseignés." };
        break;
      }
      case "sibling":
        await linkAsSibling(targetId, anchor.id, treeId, userId);
        break;
      case "spouse": {
        let family = await prisma.family.findFirst({
          where: {
            treeId,
            OR: [
              { spouseAId: anchor.id, spouseBId: targetId },
              { spouseAId: targetId, spouseBId: anchor.id },
            ],
          },
        });
        const type = z.enum(["MARRIAGE", "UNION", "RELIGIOUS", "OTHER"]).catch("MARRIAGE").parse(formData.get("unionType"));
        if (!family) {
          // Reuse a single-parent family of the anchor (children already
          // recorded with an unknown other parent) before creating one.
          family =
            (await prisma.family.findFirst({
              where: { treeId, OR: [{ spouseAId: anchor.id, spouseBId: null }, { spouseBId: anchor.id, spouseAId: null }] },
            })) ?? null;
          if (family) {
            family = await prisma.family.update({
              where: { id: family.id },
              data: family.spouseAId ? { spouseBId: targetId, type } : { spouseAId: targetId, type },
            });
          } else {
            family = await prisma.family.create({
              data: { treeId, type, spouseAId: anchor.id, spouseBId: targetId, createdById: userId },
            });
          }
        }
        await upsertFamilyEvent(family.id, treeId, userId, "MARRIAGE", readMarriage(formData));
        break;
      }
      case "child": {
        const familyId = String(formData.get("familyId") ?? "");
        const family = familyId
          ? await prisma.family.findFirst({
              where: { id: familyId, treeId, OR: [{ spouseAId: anchor.id }, { spouseBId: anchor.id }] },
            })
          : null;
        const alreadyChild = await prisma.familyChild.findFirst({ where: { childId: targetId } });
        if (family && !alreadyChild) {
          await prisma.familyChild.create({ data: { familyId: family.id, childId: targetId } });
        } else if (!family && !alreadyChild) {
          const single =
            (await prisma.family.findFirst({
              where: { treeId, OR: [{ spouseAId: anchor.id, spouseBId: null }, { spouseBId: anchor.id, spouseAId: null }] },
            })) ??
            (await prisma.family.create({ data: { treeId, spouseAId: anchor.id, createdById: userId } }));
          await prisma.familyChild.create({ data: { familyId: single.id, childId: targetId } });
        } else {
          await attachExistingChildren(anchor.id, [targetId], treeId, userId);
        }
        break;
      }
    }
  } catch (err) {
    console.error("[quickAddRelative]", err);
    return { ok: false, error: err instanceof Error ? err.message : "Enregistrement impossible." };
  }

  revalidatePath("/tree");
  revalidatePath("/persons");
  revalidatePath(`/persons/${anchor.id}`);
  revalidatePath(`/persons/${targetId}`);
  revalidatePath("/");
  return { ok: true, personId: targetId };
}
