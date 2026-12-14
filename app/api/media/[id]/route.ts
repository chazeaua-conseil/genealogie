import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { extFromMime, variantPath, type Variant } from "@/lib/media-storage";

export const runtime = "nodejs";

/**
 * Serves an uploaded file to members of its tree only. ?v=thumb|display for
 * the derived webp images, the original otherwise; ?dl=1 forces a download.
 * Files are immutable once written, so they cache for a year in the browser
 * (private: never in a shared cache).
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const session = await auth();
  if (!session?.user?.id) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await ctx.params;

  const media = await prisma.media.findFirst({
    where: { id, storageKey: { not: null }, tree: { members: { some: { userId: session.user.id } } } },
    select: { storageKey: true, mimeType: true, filename: true, hasPreview: true },
  });
  if (!media?.storageKey) return new NextResponse("Not found", { status: 404 });

  const v = req.nextUrl.searchParams.get("v");
  const variant: Variant = media.hasPreview && (v === "thumb" || v === "display") ? v : "original";
  const file = variantPath(media.storageKey, variant, extFromMime(media.mimeType));

  let size: number;
  try {
    size = (await stat(file)).size;
  } catch {
    return new NextResponse("Not found", { status: 404 });
  }

  const type = variant === "original" ? media.mimeType ?? "application/octet-stream" : "image/webp";
  const name = media.filename ?? `fichier.${extFromMime(media.mimeType)}`;
  const download = req.nextUrl.searchParams.get("dl") === "1";
  const stream = Readable.toWeb(createReadStream(file)) as ReadableStream;

  return new Response(stream, {
    headers: {
      "Content-Type": type,
      "Content-Length": String(size),
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(name)}`,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
