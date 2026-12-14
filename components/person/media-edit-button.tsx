"use client";

import { useState, useTransition } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader, DialogTrigger } from "@/components/ui/dialog";
import { documentTypeGroups } from "@/lib/media";
import { updateMediaDetails } from "@/app/persons/[id]/media/actions";

/** Pencil button that edits a photo's or document's caption, date and type. */
export function MediaEditButton({
  personId,
  mediaId,
  kind,
  caption,
  date,
  documentType,
}: {
  personId: string;
  mediaId: string;
  kind: "PHOTO" | "DOCUMENT";
  caption: string | null;
  date: string | null;
  documentType: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Modifier la légende" />}>
        <Pencil />
      </DialogTrigger>
      <DialogContent size="sm">
        <DialogHeader title={kind === "PHOTO" ? "Modifier la photo" : "Modifier le document"} />
        <form
          action={(fd) =>
            start(async () => {
              await updateMediaDetails(personId, mediaId, fd);
              setOpen(false);
            })
          }
        >
          <DialogBody className="space-y-3">
            {kind === "DOCUMENT" && (
              <div className="space-y-1.5">
                <Label htmlFor={`dt-${mediaId}`}>Type de document</Label>
                <select id={`dt-${mediaId}`} name="documentType" defaultValue={documentType ?? ""} className="h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm">
                  {documentTypeGroups().map(([group, opts]) => (
                    <optgroup key={group} label={group}>
                      {opts.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor={`cap-${mediaId}`}>{kind === "PHOTO" ? "Légende" : "Précision"}</Label>
              <Input id={`cap-${mediaId}`} name="caption" defaultValue={caption ?? ""} maxLength={300} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`date-${mediaId}`}>Date</Label>
              <Input id={`date-${mediaId}`} name="date" type="date" defaultValue={date ?? ""} />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Annuler</Button>
            <Button type="submit" disabled={pending}>Enregistrer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
