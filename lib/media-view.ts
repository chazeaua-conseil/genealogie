import { parseMediaLink } from "@/lib/drive";

export type MediaLike = {
  id: string;
  url: string;
  storageKey: string | null;
  hasPreview: boolean;
  mimeType: string | null;
};

export type MediaView = {
  /** Small image for lists and cards, or null. */
  thumbnailUrl: string | null;
  /** Large image for the carousel, or null. */
  displayUrl: string | null;
  /** Full file (original upload or Drive viewer), opened in a new tab. */
  openUrl: string;
  /** Served from our own server rather than a Drive link. */
  uploaded: boolean;
  isPdf: boolean;
};

/** One place that knows how to show a media, whether uploaded or a Drive link. */
export function mediaView(m: MediaLike): MediaView {
  if (m.storageKey) {
    const base = `/api/media/${m.id}`;
    return {
      thumbnailUrl: m.hasPreview ? `${base}?v=thumb` : null,
      displayUrl: m.hasPreview ? `${base}?v=display` : null,
      openUrl: base,
      uploaded: true,
      isPdf: m.mimeType === "application/pdf",
    };
  }
  const small = parseMediaLink(m.url, 480);
  const large = parseMediaLink(m.url, 1600);
  return {
    thumbnailUrl: small.thumbnailUrl,
    displayUrl: large.thumbnailUrl,
    openUrl: large.openUrl,
    uploaded: false,
    isPdf: /\.pdf(?:$|[?#])/i.test(m.url),
  };
}
