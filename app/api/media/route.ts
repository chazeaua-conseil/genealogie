import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { DOCUMENT_TYPES } from "@/lib/media";
import { MAX_UPLOAD_BYTES, removeStored, sniff, storeUpload } from "@/lib/media-storage";

export const runtime = "nodejs";

const documentTypeValues = DOCUMENT_TYPES.map((t) => t.value) as [
  (typeof DOCUMENT_TYPES)[number]["value"],
  ...Array<(typeof DOCUMENT_TYPES)[number]["value"]>,
];

const Fields = z.object({
  personId: z.string().min(1),
  kind: z.enum(["PHOTO", "DOCUMENT"]),
  documentType: z.enum(documentTypeValues).nullable().catch(null),
  caption: z.string().trim().max(300).transform((s) => s || null),
  date: z
    .string()
    .trim()
    .transform((s) => {
      if (!s) return null;
      const d = new Date(`${s}T12:00:00Z`);
      return Number.isNaN(d.getTime()) ? null : d;
    }),
});

const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

/** One file per request, so the browser can show progress file by file. */
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return fail("Session expirée, reconnecte-toi.", 401);
  const userId = session.user.id;

  const length = Number(req.headers.get("content-length") ?? 0);
  if (length > MAX_UPLOAD_BYTES + 64 * 1024) return fail("Fichier trop lourd (40 Mo maximum).", 413);

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return fail("Envoi illisible.");
  }

  const parsed = Fields.safeParse({
    personId: form.get("personId") ?? "",
    kind: form.get("kind") ?? "PHOTO",
    documentType: form.get("documentType") || null,
    caption: form.get("caption") ?? "",
    date: form.get("date") ?? "",
  });
  if (!parsed.success) return fail("Champs invalides.");
  const input = parsed.data;
  if (input.kind === "DOCUMENT" && !input.documentType) return fail("Choisis un type de document.");

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return fail("Aucun fichier reçu.");
  if (file.size > MAX_UPLOAD_BYTES) return fail("Fichier trop lourd (40 Mo maximum).", 413);

  const person = await prisma.person.findFirst({
    where: {
      id: input.personId,
      tree: { members: { some: { userId, role: { in: ["OWNER", "EDITOR"] } } } },
    },
    select: { id: true, treeId: true },
  });
  if (!person) return fail("Personne introuvable, ou droits insuffisants.", 403);

  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type) return fail("Format non pris en charge : JPEG, PNG, WebP, GIF, TIFF, HEIC ou PDF.", 415);

  // Id chosen up front so the folder and the row share it.
  const mediaId = randomUUID().replaceAll("-", "");
  let stored;
  try {
    stored = await storeUpload(person.treeId, mediaId, buf, type);
  } catch (e) {
    console.error("[media] write failed", e);
    return fail("Écriture du fichier impossible sur le serveur.", 500);
  }

  try {
    const last = await prisma.media.findFirst({
      where: { personId: person.id, kind: input.kind },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    const media = await prisma.media.create({
      data: {
        id: mediaId,
        treeId: person.treeId,
        personId: person.id,
        kind: input.kind,
        documentType: input.kind === "DOCUMENT" ? input.documentType : null,
        url: `/api/media/${mediaId}`,
        filename: file.name.slice(0, 200) || null,
        mimeType: type.mime,
        size: file.size,
        caption: input.caption,
        date: input.date,
        sortOrder: (last?.sortOrder ?? 0) + 1,
        createdById: userId,
        ...stored,
      },
      select: { id: true, hasPreview: true },
    });
    revalidatePath(`/persons/${person.id}`);
    revalidatePath("/tree");
    return NextResponse.json({ ok: true, id: media.id, hasPreview: media.hasPreview });
  } catch (e) {
    await removeStored(stored.storageKey);
    console.error("[media] db insert failed", e);
    return fail("Enregistrement impossible.", 500);
  }
}
