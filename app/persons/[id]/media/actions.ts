"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requirePersonForCurrentUser } from "@/lib/access";
import { isSafeHttpUrl } from "@/lib/drive";
import { DOCUMENT_TYPES } from "@/lib/media";
import { removeStored } from "@/lib/media-storage";

const documentTypeValues = DOCUMENT_TYPES.map((t) => t.value) as [
  (typeof DOCUMENT_TYPES)[number]["value"],
  ...Array<(typeof DOCUMENT_TYPES)[number]["value"]>,
];

const AddMediaSchema = z.object({
  kind: z.enum(["PHOTO", "DOCUMENT"]),
  url: z
    .string()
    .trim()
    .min(1, "Le lien est requis.")
    .refine(isSafeHttpUrl, "Le lien doit être une URL http(s) — copie l'adresse de partage Drive."),
  caption: z
    .string()
    .trim()
    .max(300)
    .transform((s) => (s.length === 0 ? null : s))
    .nullable(),
  date: z
    .string()
    .trim()
    .transform((s) => {
      if (s.length === 0) return null;
      const d = new Date(s);
      return Number.isNaN(d.getTime()) ? null : d;
    })
    .nullable(),
  documentType: z
    .enum(documentTypeValues)
    .nullable()
    .catch(null),
});

/**
 * Attaches a Drive link to a person, as a photo or as a typed document.
 * Nothing is uploaded — only the link and its metadata are stored.
 */
export async function addMedia(personId: string, formData: FormData) {
  const { person, userId } = await requirePersonForCurrentUser(personId);

  const input = AddMediaSchema.parse({
    kind: formData.get("kind") ?? "PHOTO",
    url: formData.get("url") ?? "",
    caption: formData.get("caption") ?? "",
    date: formData.get("date") ?? "",
    documentType: formData.get("documentType") || null,
  });

  if (input.kind === "DOCUMENT" && !input.documentType) {
    throw new Error("Choisis un type de document.");
  }

  // New photos land at the end of the carousel.
  const last = await prisma.media.findFirst({
    where: { personId: person.id, kind: input.kind },
    orderBy: { sortOrder: "desc" },
    select: { sortOrder: true },
  });

  await prisma.media.create({
    data: {
      treeId: person.treeId,
      personId: person.id,
      kind: input.kind,
      documentType: input.kind === "DOCUMENT" ? input.documentType : null,
      url: input.url,
      caption: input.caption,
      date: input.date,
      sortOrder: (last?.sortOrder ?? 0) + 1,
      createdById: userId,
    },
  });

  revalidatePath(`/persons/${person.id}`);
}

export async function deleteMedia(personId: string, mediaId: string) {
  const { person } = await requirePersonForCurrentUser(personId);

  // Scoped by personId so an id from another person's fiche can't be deleted.
  const media = await prisma.media.findFirst({
    where: { id: mediaId, personId: person.id },
    select: { id: true, storageKey: true },
  });
  if (!media) return;
  await prisma.media.delete({ where: { id: media.id } });
  await removeStored(media.storageKey);

  revalidatePath(`/persons/${person.id}`);
}

/** Moves a photo one slot earlier (`-1`) or later (`+1`) in the carousel. */
export async function moveMedia(
  personId: string,
  mediaId: string,
  direction: -1 | 1,
) {
  const { person } = await requirePersonForCurrentUser(personId);

  const media = await prisma.media.findFirst({
    where: { id: mediaId, personId: person.id },
  });
  if (!media) return;

  // Swap sortOrder with the adjacent sibling of the same kind, if any.
  const neighbour = await prisma.media.findFirst({
    where: {
      personId: person.id,
      kind: media.kind,
      sortOrder:
        direction === -1 ? { lt: media.sortOrder } : { gt: media.sortOrder },
    },
    orderBy: { sortOrder: direction === -1 ? "desc" : "asc" },
  });
  if (!neighbour) return;

  await prisma.$transaction([
    prisma.media.update({
      where: { id: media.id },
      data: { sortOrder: neighbour.sortOrder },
    }),
    prisma.media.update({
      where: { id: neighbour.id },
      data: { sortOrder: media.sortOrder },
    }),
  ]);

  revalidatePath(`/persons/${person.id}`);
}

const CaptionSchema = z.object({
  caption: z.string().trim().max(300).transform((s) => s || null),
  date: z.string().trim().transform((s) => {
    if (!s) return null;
    const d = new Date(`${s}T12:00:00Z`);
    return Number.isNaN(d.getTime()) ? null : d;
  }),
  documentType: z.enum(documentTypeValues).nullable().catch(null),
});

/** Edits the caption, date and (documents) type of a photo or document. */
export async function updateMediaDetails(personId: string, mediaId: string, formData: FormData) {
  const { person } = await requirePersonForCurrentUser(personId);
  const input = CaptionSchema.parse({
    caption: formData.get("caption") ?? "",
    date: formData.get("date") ?? "",
    documentType: formData.get("documentType") || null,
  });
  const media = await prisma.media.findFirst({ where: { id: mediaId, personId: person.id }, select: { id: true, kind: true } });
  if (!media) return;
  await prisma.media.update({
    where: { id: media.id },
    data: {
      caption: input.caption,
      date: input.date,
      ...(media.kind === "DOCUMENT" && input.documentType ? { documentType: input.documentType } : {}),
    },
  });
  revalidatePath(`/persons/${person.id}`);
}
