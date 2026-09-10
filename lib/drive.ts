/**
 * Google Drive link handling.
 *
 * Photos and documents are not uploaded to the VPS — they stay in Drive and we
 * only store the link. To render one we need two derived URLs:
 *
 *   - a thumbnail, embeddable in an <img>  (`drive.google.com/thumbnail?id=…`)
 *   - a viewer, opened in a new tab        (`drive.google.com/file/d/…/view`)
 *
 * Both require the file to be shared as « Tous les utilisateurs disposant du
 * lien » in Drive; a restricted file renders as a broken image. The UI warns
 * about this when a link is added.
 */

export type MediaLink = {
  /** Drive file id when the URL points at a Drive file, else null. */
  driveFileId: string | null;
  /** URL usable as an <img> src, or null when nothing can be previewed. */
  thumbnailUrl: string | null;
  /** Where the "open" affordance points. */
  openUrl: string;
  /** True for a Drive *folder* link — a common mistake, and not previewable. */
  isDriveFolder: boolean;
};

const DRIVE_FILE_PATTERNS = [
  // https://drive.google.com/file/d/<id>/view?usp=sharing
  // https://docs.google.com/document/d/<id>/edit
  /\/(?:file|document|spreadsheets|presentation)\/d\/([A-Za-z0-9_-]{10,})/,
  // https://drive.google.com/open?id=<id> · /uc?export=view&id=<id>
  /[?&]id=([A-Za-z0-9_-]{10,})/,
];

const IMAGE_EXTENSION = /\.(jpe?g|png|gif|webp|avif|bmp|heic)(?:$|[?#])/i;

/** Drive file id from any of the link shapes Drive hands out, else null. */
export function extractDriveFileId(url: string): string | null {
  if (!/(?:drive|docs)\.google\.com/i.test(url)) return null;
  for (const pattern of DRIVE_FILE_PATTERNS) {
    const m = url.match(pattern);
    if (m) return m[1];
  }
  return null;
}

/**
 * Drive-hosted preview image. `width` is a hint — Drive returns the closest
 * size it has, so ask for the display width and let the browser scale down.
 */
export function driveThumbnailUrl(fileId: string, width = 1200): string {
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w${width}`;
}

export function parseMediaLink(url: string, width = 1200): MediaLink {
  const trimmed = url.trim();
  const driveFileId = extractDriveFileId(trimmed);

  if (driveFileId) {
    return {
      driveFileId,
      thumbnailUrl: driveThumbnailUrl(driveFileId, width),
      openUrl: `https://drive.google.com/file/d/${driveFileId}/view`,
      isDriveFolder: false,
    };
  }

  const isDriveFolder = /drive\.google\.com\/drive\/folders\//i.test(trimmed);

  return {
    driveFileId: null,
    // A direct URL to an image file can be shown as-is; anything else (a PDF
    // on some archive site, a Drive folder) only gets a link.
    thumbnailUrl: !isDriveFolder && IMAGE_EXTENSION.test(trimmed) ? trimmed : null,
    openUrl: trimmed,
    isDriveFolder,
  };
}

/** Rejects anything that isn't an http(s) URL — no javascript:, no data:. */
export function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
