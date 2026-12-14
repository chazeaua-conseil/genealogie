"use client";

import { useCallback, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";
import { MediaThumb } from "./MediaThumb";

export type CarouselPhoto = {
  id: string;
  caption: string | null;
  dateLabel: string | null;
  thumbnailUrl: string | null;
  displayUrl: string | null;
  openUrl: string;
  uploaded: boolean;
};

/**
 * Photo carousel for a person's fiche: one large frame, arrows, a counter and
 * a thumbnail strip. Left/right arrow keys work once the carousel has focus,
 * so a long series of scanned photos can be flipped through without the mouse.
 */
export function PhotoCarousel({ photos }: { photos: CarouselPhoto[] }) {
  const [rawIndex, setIndex] = useState(0);
  const count = photos.length;
  // Clamped during render rather than corrected in an effect: deleting the
  // last photo shrinks the list under a stale index, and re-rendering from an
  // effect would flash the wrong frame first.
  const index = Math.min(rawIndex, Math.max(0, count - 1));

  const go = useCallback(
    (delta: number) =>
      setIndex((i) => (Math.min(i, count - 1) + delta + count) % count),
    [count],
  );

  if (count === 0) return null;
  const current = photos[index];

  return (
    <div
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          go(-1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          go(1);
        }
      }}
      className="rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
      aria-roledescription="carrousel"
      aria-label={`Photos (${count})`}
    >
      <div className="relative overflow-hidden rounded-lg border bg-muted">
        <MediaThumb
          key={current.id}
          src={current.displayUrl}
          uploaded={current.uploaded}
          alt={current.caption ?? "Photo"}
          className="mx-auto max-h-[26rem] w-full object-contain"
          fallbackClassName="h-64 w-full"
        />

        {count > 1 && (
          <>
            <CarouselArrow side="left" onClick={() => go(-1)} />
            <CarouselArrow side="right" onClick={() => go(1)} />
            <span className="absolute bottom-2 right-2 rounded-md bg-black/60 px-1.5 py-0.5 text-xs font-medium tabular-nums text-white">
              {index + 1} / {count}
            </span>
          </>
        )}
      </div>

      <div className="mt-2 flex items-baseline justify-between gap-3">
        <div className="min-w-0 text-sm">
          {current.caption && (
            <span className="font-medium">{current.caption}</span>
          )}
          {current.dateLabel && (
            <span className="text-muted-foreground">
              {current.caption ? " · " : ""}
              {current.dateLabel}
            </span>
          )}
          {!current.caption && !current.dateLabel && (
            <span className="text-muted-foreground italic">Sans légende</span>
          )}
        </div>
        <a
          href={current.openUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1 text-xs text-primary hover:underline"
        >
          <ExternalLink className="h-3 w-3" />
          {current.uploaded ? "Ouvrir l'original" : "Ouvrir dans Drive"}
        </a>
      </div>

      {count > 1 && (
        <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {photos.map((p, i) => (
            <li key={p.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Photo ${i + 1}`}
                aria-current={i === index ? "true" : undefined}
                className={cn(
                  "block h-14 w-14 overflow-hidden rounded-md border transition-opacity",
                  i === index
                    ? "ring-2 ring-brand ring-offset-1 ring-offset-background"
                    : "opacity-60 hover:opacity-100",
                )}
              >
                <MediaThumb
                  src={p.thumbnailUrl}
                  uploaded={p.uploaded}
                  alt=""
                  compact
                  className="h-full w-full object-cover"
                  fallbackClassName="h-full w-full"
                />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function CarouselArrow({
  side,
  onClick,
}: {
  side: "left" | "right";
  onClick: () => void;
}) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={side === "left" ? "Photo précédente" : "Photo suivante"}
      className={cn(
        "absolute top-1/2 -translate-y-1/2 rounded-full bg-black/45 p-1.5 text-white transition-colors hover:bg-black/70",
        side === "left" ? "left-2" : "right-2",
      )}
    >
      <Icon className="h-5 w-5" />
    </button>
  );
}
