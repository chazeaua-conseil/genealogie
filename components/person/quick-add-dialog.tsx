"use client";

import { useCallback, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Loader2, UserPlus, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PersonCombobox, type PersonOption } from "@/components/person-combobox";
import { EventPlaceInput } from "@/app/persons/_components/EventPlaceInput";
import { quickAddRelative } from "@/app/persons/relatives-actions";

export type QuickRelation = "father" | "mother" | "spouse" | "child" | "sibling";

export type QuickAddTarget = {
  anchorId: string;
  anchorName: string;
  anchorSurname: string | null;
  anchorSex: "MALE" | "FEMALE" | "UNKNOWN";
  relation: QuickRelation;
  /** Unions of the anchor, to choose the other parent of a new child. */
  unions?: Array<{ familyId: string; label: string }>;
  /** Preselected union when adding a child. */
  familyId?: string;
};

const TITLES: Record<QuickRelation, string> = {
  father: "Ajouter le père",
  mother: "Ajouter la mère",
  spouse: "Ajouter un conjoint",
  child: "Ajouter un enfant",
  sibling: "Ajouter un frère ou une sœur",
};

const selectClass =
  "flex h-9 w-full rounded-lg border border-input bg-surface px-3 py-1 text-sm outline-none transition-colors focus:border-ring focus:ring-3 focus:ring-ring/40";

export function QuickAddDialog({
  target,
  onOpenChange,
  onDone,
}: {
  target: QuickAddTarget | null;
  onOpenChange: (open: boolean) => void;
  onDone?: (personId: string) => void;
}) {
  return (
    <Dialog open={Boolean(target)} onOpenChange={onOpenChange}>
      {target && (
        <DialogContent size="lg">
          <QuickAddForm key={`${target.anchorId}-${target.relation}`} target={target} onClose={() => onOpenChange(false)} onDone={onDone} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function QuickAddForm({
  target,
  onClose,
  onDone,
}: {
  target: QuickAddTarget;
  onClose: () => void;
  onDone?: (personId: string) => void;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"new" | "existing">("new");
  const [living, setLiving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const defaultSex =
    target.relation === "father"
      ? "MALE"
      : target.relation === "mother"
        ? "FEMALE"
        : target.relation === "spouse"
          ? target.anchorSex === "MALE"
            ? "FEMALE"
            : target.anchorSex === "FEMALE"
              ? "MALE"
              : "UNKNOWN"
          : "UNKNOWN";
  const [sex, setSex] = useState(defaultSex);

  // French records: children and siblings usually carry the father's name.
  const defaultSurname =
    target.relation === "father" || target.relation === "sibling"
      ? (target.anchorSurname ?? "")
      : target.relation === "child" && target.anchorSex === "MALE"
        ? (target.anchorSurname ?? "")
        : "";

  const search = useCallback(async (q: string, signal: AbortSignal): Promise<PersonOption[]> => {
    const res = await fetch(`/api/persons/search?q=${encodeURIComponent(q)}`, { signal });
    return res.ok ? res.json() : [];
  }, []);

  function submit(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const r = await quickAddRelative(formData);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      onClose();
      router.refresh();
      onDone?.(r.personId);
    });
  }

  return (
    <form action={submit} className="flex min-h-0 flex-1 flex-col">
      <DialogHeader
        icon={<UserPlus className="size-4.5" />}
        title={TITLES[target.relation]}
        description={
          <>
            Lien avec <span className="font-medium text-foreground">{target.anchorName}</span>
          </>
        }
      />
      <input type="hidden" name="anchorId" value={target.anchorId} />
      <input type="hidden" name="relation" value={target.relation} />

      <DialogBody className="space-y-5">
        <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5 text-sm">
          {(["new", "existing"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors",
                mode === m ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m === "new" ? <UserPlus className="size-3.5" /> : <Users className="size-3.5" />}
              {m === "new" ? "Nouvelle personne" : "Personne déjà dans l'arbre"}
            </button>
          ))}
        </div>

        {mode === "existing" ? (
          <div className="space-y-1.5">
            <Label>Rechercher dans l&apos;arbre</Label>
            <PersonCombobox name="existingId" search={search} required excludeIds={[target.anchorId]} autoFocus placeholder="Nom, prénom…" />
          </div>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="qa-given">Prénom(s)</Label>
                <Input id="qa-given" name="givenName" autoFocus autoComplete="off" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-surname">Nom de naissance</Label>
                <Input id="qa-surname" name="surname" defaultValue={defaultSurname} autoComplete="off" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="space-y-1.5">
                <Label>Sexe</Label>
                <input type="hidden" name="sex" value={sex} />
                <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5 text-sm">
                  {(
                    [
                      ["MALE", "Homme"],
                      ["FEMALE", "Femme"],
                      ["UNKNOWN", "Inconnu"],
                    ] as const
                  ).map(([v, label]) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setSex(v)}
                      className={cn(
                        "rounded-md px-3 py-1 font-medium transition-colors",
                        sex === v ? "bg-background shadow-sm" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="mt-5 inline-flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="isLiving"
                  checked={living}
                  onChange={(e) => setLiving(e.target.checked)}
                  className="size-4 accent-[var(--primary)]"
                />
                Personne vivante
              </label>
            </div>

            <fieldset className="space-y-3 rounded-xl border border-border p-3.5">
              <legend className="px-1 text-sm font-medium">Naissance</legend>
              <DateField name="birth.date" />
              <EventPlaceInput fieldPrefix="birth" />
            </fieldset>

            {!living && (
              <fieldset className="space-y-3 rounded-xl border border-border p-3.5">
                <legend className="px-1 text-sm font-medium">Décès</legend>
                <DateField name="death.date" />
                <EventPlaceInput fieldPrefix="death" />
              </fieldset>
            )}
          </>
        )}

        {target.relation === "spouse" && (
          <fieldset className="space-y-3 rounded-xl border border-border p-3.5">
            <legend className="px-1 text-sm font-medium">Union</legend>
            <div className="grid gap-3 sm:grid-cols-[180px_1fr]">
              <div className="space-y-1.5">
                <Label htmlFor="qa-union">Type</Label>
                <select id="qa-union" name="unionType" className={selectClass} defaultValue="MARRIAGE">
                  <option value="MARRIAGE">Mariage civil</option>
                  <option value="RELIGIOUS">Mariage religieux</option>
                  <option value="UNION">Union libre / PACS</option>
                  <option value="OTHER">Autre</option>
                </select>
              </div>
              <DateField name="marriage.date" label="Date de l'union" />
            </div>
            <EventPlaceInput fieldPrefix="marriage" />
          </fieldset>
        )}

        {target.relation === "child" && (target.unions?.length ?? 0) > 0 && (
          <div className="space-y-1.5">
            <Label htmlFor="qa-family">Autre parent</Label>
            <select id="qa-family" name="familyId" defaultValue={target.familyId ?? target.unions![0].familyId} className={selectClass}>
              {target.unions!.map((u) => (
                <option key={u.familyId} value={u.familyId}>
                  {u.label}
                </option>
              ))}
              <option value="">Inconnu / non renseigné</option>
            </select>
          </div>
        )}

        {error && (
          <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}
      </DialogBody>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Enregistrer
        </Button>
      </DialogFooter>
    </form>
  );
}

export function DateField({ name, label = "Date", defaultValue }: { name: string; label?: string; defaultValue?: string }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={name}>{label}</Label>
      <Input id={name} name={name} defaultValue={defaultValue} placeholder="12/03/1850, mars 1850, vers 1850…" autoComplete="off" />
    </div>
  );
}
