"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarPlus, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { EventPlaceInput } from "@/app/persons/_components/EventPlaceInput";
import { deletePersonEvent, savePersonEvent } from "@/app/persons/[id]/events-actions";
import { PERSON_EVENT_TYPES } from "@/lib/events";
import { DateField } from "./quick-add-dialog";

export type EditableEvent = {
  id: string;
  type: string;
  dateInput: string;
  placeText: string;
  countryCode: string | null;
  description: string | null;
  notes: string | null;
};

const selectClass =
  "flex h-9 w-full rounded-lg border border-input bg-surface px-3 py-1 text-sm outline-none transition-colors focus:border-ring focus:ring-3 focus:ring-ring/40";

const groups = Array.from(
  PERSON_EVENT_TYPES.reduce((m, t) => m.set(t.group, [...(m.get(t.group) ?? []), t]), new Map<string, typeof PERSON_EVENT_TYPES>()),
);

/** "Ajouter un événement" button, or the pencil of an existing event. */
export function EventDialogButton({
  personId,
  event,
  variant = "add",
}: {
  personId: string;
  event?: EditableEvent;
  variant?: "add" | "icon";
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {variant === "add" ? (
        <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Plus /> Ajouter un événement
        </Button>
      ) : (
        <button
          onClick={() => setOpen(true)}
          aria-label="Modifier l'événement"
          className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground opacity-0 transition-opacity hover:bg-muted hover:text-foreground focus:opacity-100 group-hover:opacity-100"
        >
          <Pencil className="size-3.5" />
        </button>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <DialogContent size="lg">
            <EventForm personId={personId} event={event} onClose={() => setOpen(false)} />
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

function EventForm({ personId, event, onClose }: { personId: string; event?: EditableEvent; onClose: () => void }) {
  const router = useRouter();
  const [type, setType] = useState(event?.type ?? "RESIDENCE");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const describe = PERSON_EVENT_TYPES.find((t) => t.value === type)?.describe;

  function submit(fd: FormData) {
    setError(null);
    start(async () => {
      const r = await savePersonEvent(personId, event?.id ?? null, fd);
      if (!r.ok) return setError(r.error);
      onClose();
      router.refresh();
    });
  }

  function remove() {
    if (!event || !confirm("Supprimer cet événement ?")) return;
    start(async () => {
      const r = await deletePersonEvent(personId, event.id);
      if (!r.ok) return setError(r.error);
      onClose();
      router.refresh();
    });
  }

  return (
    <form action={submit} className="flex min-h-0 flex-1 flex-col">
      <DialogHeader icon={<CalendarPlus className="size-4.5" />} title={event ? "Modifier l'événement" : "Nouvel événement"} />
      <DialogBody className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="ev-type">Type</Label>
            <select id="ev-type" name="type" value={type} onChange={(e) => setType(e.target.value)} className={selectClass}>
              {groups.map(([group, items]) => (
                <optgroup key={group} label={group}>
                  {items.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <DateField name="event.date" defaultValue={event?.dateInput} />
        </div>
        <EventPlaceInput fieldPrefix="event" defaultPlaceText={event?.placeText} defaultCountryCode={event?.countryCode ?? undefined} />
        <div className="space-y-1.5">
          <Label htmlFor="ev-desc">{describe ?? "Précision"}</Label>
          <Input id="ev-desc" name="description" defaultValue={event?.description ?? ""} placeholder={describe ? `${describe}…` : "Facultatif"} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ev-notes">Notes</Label>
          <textarea
            id="ev-notes"
            name="notes"
            rows={3}
            defaultValue={event?.notes ?? ""}
            placeholder="Source, transcription, remarques…"
            className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm outline-none transition-colors focus:border-ring focus:ring-3 focus:ring-ring/40"
          />
        </div>
        {error && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogBody>
      <DialogFooter className="sm:justify-between">
        {event ? (
          <Button type="button" variant="destructive" onClick={remove} disabled={pending}>
            <Trash2 /> Supprimer
          </Button>
        ) : (
          <span />
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row">
          <Button type="button" variant="outline" onClick={onClose}>
            Annuler
          </Button>
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Enregistrer
          </Button>
        </div>
      </DialogFooter>
    </form>
  );
}
