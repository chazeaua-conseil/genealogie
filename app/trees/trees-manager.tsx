"use client";

import { useState, useTransition } from "react";
import { Check, FolderTree, Image as ImageIcon, Loader2, MoreHorizontal, Pencil, Plus, Trash2, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@/components/ui/menu";
import { createTree, deleteTree, switchTree, updateTree } from "./actions";

type T = {
  id: string;
  name: string;
  description: string | null;
  role: string;
  persons: number;
  members: number;
  media: number;
  updatedAt: string;
};

const ROLE: Record<string, string> = { OWNER: "Propriétaire", EDITOR: "Éditeur", VIEWER: "Lecteur" };

export function TreesManager({ trees, currentId, openNew }: { trees: T[]; currentId: string; openNew: boolean }) {
  const [creating, setCreating] = useState(openNew);
  const [editing, setEditing] = useState<T | null>(null);
  const [deleting, setDeleting] = useState<T | null>(null);
  const [pending, start] = useTransition();

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {trees.map((t) => {
          const current = t.id === currentId;
          return (
            <article key={t.id} className={cn("surface-card relative flex flex-col p-5", current && "border-primary ring-2 ring-primary/15")}>
              <div className="flex items-start gap-3">
                <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-subtle font-heading text-lg font-semibold text-accent-foreground">
                  {t.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="truncate font-heading text-lg font-semibold">{t.name}</h2>
                  <p className="text-xs text-muted-foreground">{ROLE[t.role] ?? t.role}</p>
                </div>
                {t.role === "OWNER" && (
                  <Menu>
                    <MenuTrigger aria-label="Actions" className="inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
                      <MoreHorizontal className="size-4" />
                    </MenuTrigger>
                    <MenuContent align="end">
                      <MenuItem onClick={() => setEditing(t)}>
                        <Pencil /> Renommer
                      </MenuItem>
                      <MenuItem onClick={() => setDeleting(t)} className="text-destructive">
                        <Trash2 className="!text-destructive" /> Supprimer
                      </MenuItem>
                    </MenuContent>
                  </Menu>
                )}
              </div>
              {t.description && <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{t.description}</p>}
              <div className="mt-4 flex gap-4 text-sm text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <FolderTree className="size-3.5" /> {t.persons}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Users className="size-3.5" /> {t.members}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ImageIcon className="size-3.5" /> {t.media}
                </span>
              </div>
              <div className="mt-auto pt-5">
                {current ? (
                  <span className="inline-flex h-9 items-center gap-1.5 text-sm font-medium text-primary">
                    <Check className="size-4" /> Arbre actif
                  </span>
                ) : (
                  <Button variant="outline" disabled={pending} onClick={() => start(() => switchTree(t.id))}>
                    Ouvrir cet arbre
                  </Button>
                )}
              </div>
            </article>
          );
        })}
        <button
          onClick={() => setCreating(true)}
          className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-border text-muted-foreground transition-colors hover:border-primary hover:bg-brand-subtle/40 hover:text-accent-foreground"
        >
          <Plus className="size-6" />
          <span className="font-medium">Nouvel arbre</span>
        </button>
      </div>

      <TreeFormDialog
        open={creating || editing !== null}
        tree={editing}
        onClose={() => {
          setCreating(false);
          setEditing(null);
        }}
      />

      <Dialog open={deleting !== null} onOpenChange={(o) => !o && setDeleting(null)}>
        {deleting && <DeleteDialog tree={deleting} onClose={() => setDeleting(null)} />}
      </Dialog>
    </>
  );
}

function TreeFormDialog({ open, tree, onClose }: { open: boolean; tree: T | null; onClose: () => void }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {open && (
        <DialogContent>
          <form
            action={(fd) =>
              start(async () => {
                setError(null);
                try {
                  if (tree) {
                    await updateTree(tree.id, fd);
                    onClose();
                  } else {
                    await createTree(fd);
                  }
                } catch (e) {
                  if (e && typeof e === "object" && "digest" in e) throw e;
                  setError(e instanceof Error ? e.message : "Erreur");
                }
              })
            }
            className="flex flex-col"
          >
            <DialogHeader icon={<FolderTree className="size-4.5" />} title={tree ? "Renommer l'arbre" : "Nouvel arbre"} description={tree ? undefined : "Vous en serez propriétaire et pourrez inviter d'autres membres de la famille."} />
            <DialogBody className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="tree-name">Nom</Label>
                <Input id="tree-name" name="name" required defaultValue={tree?.name} placeholder="Ex. Branche maternelle Lassince" autoFocus />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tree-desc">Description</Label>
                <textarea
                  id="tree-desc"
                  name="description"
                  rows={3}
                  defaultValue={tree?.description ?? ""}
                  className="w-full rounded-lg border border-input bg-surface px-3 py-2 text-sm outline-none focus:border-ring focus:ring-3 focus:ring-ring/40"
                />
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Annuler
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Loader2 className="animate-spin" />}
                {tree ? "Enregistrer" : "Créer l'arbre"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      )}
    </Dialog>
  );
}

function DeleteDialog({ tree, onClose }: { tree: T; onClose: () => void }) {
  const [value, setValue] = useState("");
  const [pending, start] = useTransition();
  return (
    <DialogContent size="sm">
      <DialogHeader icon={<Trash2 className="size-4.5" />} title="Supprimer l'arbre" description="Cette action est définitive : personnes, unions, événements et médias de cet arbre seront effacés." />
      <DialogBody className="space-y-2">
        <Label htmlFor="confirm-name">
          Tapez <span className="font-semibold">{tree.name}</span> pour confirmer
        </Label>
        <Input id="confirm-name" value={value} onChange={(e) => setValue(e.target.value)} autoComplete="off" />
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Annuler
        </Button>
        <Button variant="destructive" disabled={value.trim() !== tree.name || pending} onClick={() => start(() => deleteTree(tree.id, value))}>
          {pending && <Loader2 className="animate-spin" />}
          Supprimer définitivement
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
