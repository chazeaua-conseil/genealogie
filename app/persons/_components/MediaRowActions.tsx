"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deleteMedia, moveMedia } from "../[id]/media/actions";

/**
 * Per-item controls in the media management lists: reorder (photos only, to
 * set which one leads the carousel) and delete. Deleting only drops the link —
 * the file itself stays in Drive — which the confirmation says explicitly.
 */
export function MediaRowActions({
  personId,
  mediaId,
  label,
  showReorder = false,
  canMoveUp = false,
  canMoveDown = false,
  uploaded = false,
}: {
  personId: string;
  mediaId: string;
  label: string;
  showReorder?: boolean;
  canMoveUp?: boolean;
  canMoveDown?: boolean;
  uploaded?: boolean;
}) {
  return (
    <div className="flex items-center gap-1 shrink-0">
      {showReorder && (
        <>
          <form action={moveMedia.bind(null, personId, mediaId, -1)}>
            <Button
              type="submit"
              variant="ghost"
              size="icon-sm"
              disabled={!canMoveUp}
              aria-label="Déplacer avant"
            >
              <ArrowUp />
            </Button>
          </form>
          <form action={moveMedia.bind(null, personId, mediaId, 1)}>
            <Button
              type="submit"
              variant="ghost"
              size="icon-sm"
              disabled={!canMoveDown}
              aria-label="Déplacer après"
            >
              <ArrowDown />
            </Button>
          </form>
        </>
      )}
      <form
        action={deleteMedia.bind(null, personId, mediaId)}
        onSubmit={(e) => {
          if (
            !confirm(
              uploaded
                ? `Supprimer définitivement "${label}" ? Le fichier sera effacé du serveur.`
                : `Retirer "${label}" de la fiche ? Le fichier reste dans Drive, seul le lien est supprimé.`,
            )
          ) {
            e.preventDefault();
          }
        }}
      >
        <Button
          type="submit"
          variant="ghost"
          size="icon-sm"
          aria-label="Supprimer"
          className="text-destructive"
        >
          <Trash2 />
        </Button>
      </form>
    </div>
  );
}
