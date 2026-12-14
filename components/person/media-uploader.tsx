"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, CheckCircle2, FileText, Loader2, UploadCloud, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogBody, DialogContent, DialogFooter, DialogHeader } from "@/components/ui/dialog";
import { documentTypeGroups } from "@/lib/media";
import { cn } from "@/lib/utils";

const MAX_BYTES = 40 * 1024 * 1024;
const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/tiff,image/heic,image/heif,image/avif,application/pdf,.heic,.heif";

type Status = "pending" | "uploading" | "done" | "error";

type Item = {
  key: string;
  file: File;
  preview: string | null;
  kind: "PHOTO" | "DOCUMENT";
  documentType: string;
  caption: string;
  date: string;
  status: Status;
  progress: number;
  error: string | null;
  /** Refused by the server for good (wrong format, too big): not retried. */
  fatal: boolean;
};

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function humanSize(n: number) {
  return n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} Ko` : `${(n / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`;
}

function toItem(file: File, defaultKind: "PHOTO" | "DOCUMENT"): Item {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  const previewable = /^image\/(jpeg|png|webp|gif|avif)$/.test(file.type);
  return {
    key: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 7)}`,
    file,
    preview: previewable ? URL.createObjectURL(file) : null,
    kind: isPdf ? "DOCUMENT" : defaultKind,
    documentType: "",
    caption: "",
    date: "",
    status: file.size > MAX_BYTES ? "error" : "pending",
    progress: 0,
    error: file.size > MAX_BYTES ? "Fichier trop lourd (40 Mo maximum)." : null,
    fatal: file.size > MAX_BYTES,
  };
}

function upload(personId: string, item: Item, onProgress: (p: number) => void): Promise<{ ok: boolean; error?: string; status?: number }> {
  return new Promise((resolve) => {
    const body = new FormData();
    body.set("personId", personId);
    body.set("kind", item.kind);
    body.set("documentType", item.kind === "DOCUMENT" ? item.documentType : "");
    body.set("caption", item.caption);
    body.set("date", item.date);
    body.set("file", item.file);
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/media");
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      try {
        const res = JSON.parse(xhr.responseText) as { ok: boolean; error?: string };
        resolve(xhr.status < 300 ? res : { ok: false, error: res.error ?? `Erreur ${xhr.status}`, status: xhr.status });
      } catch {
        resolve({ ok: false, error: xhr.status === 413 ? "Fichier trop lourd." : `Erreur ${xhr.status}`, status: xhr.status });
      }
    };
    xhr.onerror = () => resolve({ ok: false, error: "Connexion interrompue." });
    xhr.send(body);
  });
}

/**
 * Drop zone for a fiche's Médias tab. Dropped or picked files open a review
 * dialog — each file gets its kind (photo or document, PDFs default to
 * document), a document type, a caption and a date — then go up one by one
 * with a progress bar. The page refreshes once everything is through.
 */
export function MediaUploader({
  personId,
  defaultKind = "PHOTO",
  compact = false,
}: {
  personId: string;
  defaultKind?: "PHOTO" | "DOCUMENT";
  compact?: boolean;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [open, setOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const groups = documentTypeGroups();

  const addFiles = (files: FileList | File[]) => {
    const list = Array.from(files);
    if (!list.length) return;
    setItems((prev) => [...prev.filter((i) => i.status !== "done"), ...list.map((f) => toItem(f, defaultKind))]);
    setOpen(true);
  };

  const patch = (key: string, p: Partial<Item>) => setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...p } : i)));

  const remove = (key: string) =>
    setItems((prev) => {
      const it = prev.find((i) => i.key === key);
      if (it?.preview) URL.revokeObjectURL(it.preview);
      return prev.filter((i) => i.key !== key);
    });

  const close = () => {
    if (busy) return;
    items.forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
    setItems([]);
    setOpen(false);
  };

  const todo = items.filter((i) => i.status === "pending" || (i.status === "error" && !i.fatal));
  const missingType = todo.some((i) => i.kind === "DOCUMENT" && !i.documentType);

  const send = async () => {
    setBusy(true);
    let failures = 0;
    for (const it of todo) {
      patch(it.key, { status: "uploading", progress: 0, error: null });
      const res = await upload(personId, it, (p) => patch(it.key, { progress: p }));
      if (res.ok) patch(it.key, { status: "done", progress: 1 });
      else {
        failures++;
        patch(it.key, { status: "error", error: res.error ?? "Échec de l'envoi.", fatal: res.status === 413 || res.status === 415 });
      }
    }
    setBusy(false);
    router.refresh();
    if (failures === 0) {
      items.forEach((i) => i.preview && URL.revokeObjectURL(i.preview));
      setItems([]);
      setOpen(false);
    }
  };

  return (
    <>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
        className={cn(
          "flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-muted/30 text-center transition-colors",
          compact ? "px-4 py-4" : "px-6 py-8",
          dragging && "border-primary bg-primary/5",
        )}
      >
        <UploadCloud className={cn("text-muted-foreground", compact ? "size-5" : "size-8")} />
        <div className="text-sm">
          <span className="font-medium">Glissez vos photos ou actes ici</span>
          <span className="text-muted-foreground"> ou </span>
          <button type="button" onClick={() => inputRef.current?.click()} className="font-medium text-primary hover:underline">
            choisissez des fichiers
          </button>
        </div>
        {!compact && <p className="text-xs text-muted-foreground">JPEG, PNG, WebP, HEIC, TIFF ou PDF · 40 Mo maximum par fichier</p>}
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <Dialog open={open} onOpenChange={(o) => (o ? setOpen(true) : close())}>
        <DialogContent size="lg">
          <DialogHeader
            icon={<UploadCloud className="size-4" />}
            title={`Envoyer ${items.length} fichier${items.length > 1 ? "s" : ""}`}
            description="Précisez pour chaque fichier s'il s'agit d'une photo ou d'un document, et ajoutez une légende si vous le souhaitez."
          />
          <DialogBody className="space-y-3">
            {items.map((it) => (
              <div key={it.key} className="flex gap-3 rounded-xl border border-border p-3">
                <div className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
                  {it.preview ? (
                    // eslint-disable-next-line @next/next/no-img-element -- local object URL
                    <img src={it.preview} alt="" className="size-full object-cover" />
                  ) : (
                    <FileText className="size-7 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{it.file.name}</div>
                      <div className="text-xs text-muted-foreground">{humanSize(it.file.size)}</div>
                    </div>
                    {it.status === "done" && <CheckCircle2 className="size-4 text-emerald-600" />}
                    {it.status === "uploading" && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
                    {!busy && it.status !== "done" && (
                      <button type="button" onClick={() => remove(it.key)} aria-label="Retirer" className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground">
                        <X className="size-4" />
                      </button>
                    )}
                  </div>

                  {(it.status === "pending" || it.status === "error") && !it.fatal && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <select value={it.kind} onChange={(e) => patch(it.key, { kind: e.target.value as Item["kind"] })} className={selectClass} aria-label="Nature">
                        <option value="PHOTO">Photo</option>
                        <option value="DOCUMENT">Document / acte</option>
                      </select>
                      {it.kind === "DOCUMENT" ? (
                        <select
                          value={it.documentType}
                          onChange={(e) => patch(it.key, { documentType: e.target.value })}
                          className={cn(selectClass, !it.documentType && "text-muted-foreground")}
                          aria-label="Type de document"
                        >
                          <option value="">Type de document…</option>
                          {groups.map(([group, opts]) => (
                            <optgroup key={group} label={group}>
                              {opts.map((o) => (
                                <option key={o.value} value={o.value}>{o.label}</option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                      ) : (
                        <Input type="date" value={it.date} onChange={(e) => patch(it.key, { date: e.target.value })} aria-label="Date de la photo" />
                      )}
                      <Input
                        value={it.caption}
                        onChange={(e) => patch(it.key, { caption: e.target.value })}
                        placeholder={it.kind === "PHOTO" ? "Légende (ex. Mariage à Riom, 1921)" : "Précision (ex. Registre de Thiers, vue 42)"}
                        className="sm:col-span-2"
                        maxLength={300}
                      />
                      {it.kind === "DOCUMENT" && (
                        <Input type="date" value={it.date} onChange={(e) => patch(it.key, { date: e.target.value })} aria-label="Date de l'acte" className="sm:col-span-2" />
                      )}
                    </div>
                  )}

                  {it.status === "uploading" && (
                    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.round(it.progress * 100)}%` }} />
                    </div>
                  )}
                  {it.error && (
                    <p className="flex items-center gap-1.5 text-xs text-destructive">
                      <AlertCircle className="size-3.5" /> {it.error}
                    </p>
                  )}
                </div>
              </div>
            ))}
            <button type="button" onClick={() => inputRef.current?.click()} disabled={busy} className="text-sm font-medium text-primary hover:underline disabled:opacity-50">
              + Ajouter d&apos;autres fichiers
            </button>
          </DialogBody>
          <DialogFooter>
            {missingType && <span className="mr-auto text-xs text-muted-foreground">Choisissez le type de chaque document.</span>}
            <Button variant="outline" onClick={close} disabled={busy}>
              Annuler
            </Button>
            <Button onClick={send} disabled={busy || todo.length === 0 || missingType}>
              {busy ? <Loader2 className="animate-spin" /> : <UploadCloud />}
              {busy ? "Envoi…" : `Envoyer${todo.length > 1 ? ` (${todo.length})` : ""}`}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
