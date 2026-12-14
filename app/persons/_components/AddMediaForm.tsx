import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { documentTypeGroups } from "@/lib/media";
import { addMedia } from "../[id]/media/actions";

const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs";

/**
 * Collapsed "add a Drive link" form, shared by the photo and document
 * sections of a fiche. Uncontrolled inputs on purpose — React resets the form
 * once the Server Action resolves, so consecutive links can be pasted in a row.
 */
export function AddMediaForm({
  personId,
  kind,
}: {
  personId: string;
  kind: "PHOTO" | "DOCUMENT";
}) {
  const isDocument = kind === "DOCUMENT";

  return (
    <details className="mt-4 rounded-lg border bg-surface">
      <summary className="cursor-pointer select-none px-4 py-2.5 text-sm font-medium marker:text-muted-foreground">
        {isDocument ? "Ou lier un document Google Drive" : "Ou lier une photo Google Drive"}
      </summary>

      <form
        action={addMedia.bind(null, personId)}
        className="space-y-4 border-t px-4 py-4"
      >
        <input type="hidden" name="kind" value={kind} />

        <div className="space-y-1.5">
          <Label htmlFor={`${kind}-url`}>Lien Google Drive</Label>
          <Input
            id={`${kind}-url`}
            name="url"
            type="url"
            required
            placeholder="https://drive.google.com/file/d/…/view"
          />
          <p className="text-xs text-muted-foreground text-pretty">
            Dans Drive : clic droit sur le fichier &gt; Partager &gt; passer
            l&apos;accès général à &laquo;&nbsp;Tous les utilisateurs disposant
            du lien&nbsp;&raquo;, puis copier le lien. Sans ce partage,
            l&apos;aperçu ne peut pas s&apos;afficher.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {isDocument && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="documentType">Type de document</Label>
              <select
                id="documentType"
                name="documentType"
                required
                defaultValue=""
                className={selectClass}
              >
                <option value="" disabled>
                  Choisir un type…
                </option>
                {documentTypeGroups().map(([group, options]) => (
                  <optgroup key={group} label={group}>
                    {options.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={`${kind}-caption`}>
              {isDocument ? "Référence / précision" : "Légende"}
            </Label>
            <Input
              id={`${kind}-caption`}
              name="caption"
              maxLength={300}
              placeholder={
                isDocument
                  ? "Cote 4E 123/5, Riom…"
                  : "Mariage de Jean et Marie…"
              }
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor={`${kind}-date`}>
              {isDocument ? "Date de l'acte" : "Date du cliché"}
            </Label>
            <Input id={`${kind}-date`} name="date" type="date" />
          </div>
        </div>

        <Button type="submit" size="lg">
          <Plus className="h-4 w-4" />
          {isDocument ? "Ajouter le document" : "Ajouter la photo"}
        </Button>
      </form>
    </details>
  );
}
