import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Files uploaded to the server (photos, scans of civil records).
 *
 * Layout under MEDIA_DIR, one folder per media:
 *
 *   <treeId>/<mediaId>/original.<ext>   the file as sent, never modified
 *   <treeId>/<mediaId>/display.webp     images only — max 1600 px, EXIF-rotated
 *   <treeId>/<mediaId>/thumb.webp       images only — 480 px wide
 *
 * In production MEDIA_DIR is a Docker volume (see docker-compose.yml), mirrored
 * daily into the backups folder by scripts/backup.sh.
 */
export const MEDIA_DIR = path.resolve(
  process.env.MEDIA_DIR ?? path.join(process.cwd(), "data", "media"),
);

export const MAX_UPLOAD_BYTES = 40 * 1024 * 1024;

export type Variant = "original" | "display" | "thumb";

type Sniffed = { mime: string; ext: string; image: boolean };

/**
 * File type from its first bytes — the browser-supplied type and extension
 * are not trusted. Anything not listed here (SVG, HTML, executables…) is
 * refused, so nothing we serve back can run script in the page.
 */
export function sniff(buf: Buffer): Sniffed | null {
  const ascii = (start: number, end: number) => buf.subarray(start, end).toString("latin1");
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg", image: true };
  if (buf[0] === 0x89 && ascii(1, 4) === "PNG") return { mime: "image/png", ext: "png", image: true };
  if (ascii(0, 4) === "GIF8") return { mime: "image/gif", ext: "gif", image: true };
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return { mime: "image/webp", ext: "webp", image: true };
  if (ascii(0, 4) === "II*\0" || ascii(0, 4) === "MM\0*") return { mime: "image/tiff", ext: "tif", image: true };
  if (ascii(4, 8) === "ftyp") {
    const brand = ascii(8, 12);
    if (["heic", "heix", "hevc", "heim", "heis", "mif1", "msf1"].includes(brand)) return { mime: "image/heic", ext: "heic", image: true };
    if (brand === "avif") return { mime: "image/avif", ext: "avif", image: true };
  }
  if (ascii(0, 5) === "%PDF-") return { mime: "application/pdf", ext: "pdf", image: false };
  return null;
}

function dirFor(storageKey: string) {
  // storageKey is built by us from two cuids, but stay strict anyway.
  if (!/^[a-z0-9]+\/[a-z0-9]+$/i.test(storageKey)) throw new Error("Bad storage key");
  return path.join(MEDIA_DIR, storageKey);
}

export function variantPath(storageKey: string, variant: Variant, ext: string) {
  const dir = dirFor(storageKey);
  return path.join(dir, variant === "original" ? `original.${ext}` : `${variant}.webp`);
}

export type StoredFile = {
  storageKey: string;
  hasPreview: boolean;
  width: number | null;
  height: number | null;
};

/**
 * Writes the original and, for images, the two derived sizes. A format sharp
 * cannot decode (HEIC from an iPhone, an exotic TIFF) is still kept — it just
 * has no preview and is offered as a download.
 */
export async function storeUpload(
  treeId: string,
  mediaId: string,
  buf: Buffer,
  kind: Sniffed,
): Promise<StoredFile> {
  const storageKey = `${treeId}/${mediaId}`;
  const dir = dirFor(storageKey);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `original.${kind.ext}`), buf);

  if (!kind.image) return { storageKey, hasPreview: false, width: null, height: null };

  try {
    const sharp = (await import("sharp")).default;
    const base = sharp(buf, { failOn: "none", limitInputPixels: 200_000_000 }).rotate();
    const display = await base
      .clone()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toFile(path.join(dir, "display.webp"));
    await base
      .clone()
      .resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 75 })
      .toFile(path.join(dir, "thumb.webp"));
    return { storageKey, hasPreview: true, width: display.width, height: display.height };
  } catch (e) {
    console.warn(`[media] no preview for ${storageKey}:`, (e as Error).message);
    return { storageKey, hasPreview: false, width: null, height: null };
  }
}

export async function removeStored(storageKey: string | null) {
  if (!storageKey) return;
  await rm(dirFor(storageKey), { recursive: true, force: true });
}

export function extFromMime(mime: string | null): string {
  switch (mime) {
    case "image/jpeg": return "jpg";
    case "image/png": return "png";
    case "image/gif": return "gif";
    case "image/webp": return "webp";
    case "image/tiff": return "tif";
    case "image/heic": return "heic";
    case "image/avif": return "avif";
    case "application/pdf": return "pdf";
    default: return "bin";
  }
}
