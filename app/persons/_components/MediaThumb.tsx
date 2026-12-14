"use client";

import { useState } from "react";
import { ImageOff } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Preview of a Drive-hosted image. Drive only serves the thumbnail when the
 * file is shared with « Tous les utilisateurs disposant du lien » — anything
 * else 404s, so a failed load is a sharing problem far more often than a dead
 * link, and the fallback says exactly that.
 *
 * A plain <img> rather than next/image: the URLs are user-supplied and can
 * point anywhere, which next/image rejects at runtime unless the host is in
 * remotePatterns. Drive already serves a sized thumbnail, so there is nothing
 * for the optimizer to do either.
 */
export function MediaThumb({
  src,
  alt,
  className,
  fallbackClassName,
  compact = false,
  uploaded = false,
}: {
  src: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
  compact?: boolean;
  uploaded?: boolean;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={cn(
          "flex flex-col items-center justify-center gap-1 bg-muted text-muted-foreground text-center",
          fallbackClassName,
        )}
      >
        <ImageOff className={compact ? "h-4 w-4" : "h-6 w-6"} />
        {!compact && (
          <span className="text-xs px-3 text-pretty">
            {uploaded
              ? "Pas d'aperçu pour ce format — ouvrez le fichier."
              : src
              ? "Aperçu indisponible — vérifie que le fichier Drive est partagé avec « Tous les utilisateurs disposant du lien »."
              : "Pas d'aperçu pour ce lien."}
          </span>
        )}
      </div>
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element -- see note above
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
