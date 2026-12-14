"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { ArrowRight, BookUser, CornerDownLeft, FolderTree, LayoutDashboard, Network, Plus, Search, Type } from "lucide-react";
import { cn } from "@/lib/utils";
import { SexDot } from "@/components/person/sex-dot";

type Hit = {
  id: string;
  givenName: string | null;
  surname: string | null;
  sex: "MALE" | "FEMALE" | "UNKNOWN";
  isLiving: boolean;
  birthYear: number | null;
  deathYear: number | null;
};

type Row =
  | { kind: "person"; person: Hit }
  | { kind: "link"; label: string; href: string; icon: typeof Search };

const LINKS: Array<{ label: string; href: string; icon: typeof Search }> = [
  { label: "Tableau de bord", href: "/", icon: LayoutDashboard },
  { label: "Arbre interactif", href: "/tree", icon: Network },
  { label: "Toutes les personnes", href: "/persons", icon: BookUser },
  { label: "Patronymes", href: "/surnames", icon: Type },
  { label: "Ajouter une personne", href: "/persons/new", icon: Plus },
  { label: "Mes arbres", href: "/trees", icon: FolderTree },
];

/** ⌘K search: persons of the current tree first, then app shortcuts. */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [result, setResult] = useState<{ query: string; hits: Hit[] }>({ query: "", hits: [] });
  const [rawActive, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Every state update happens in the debounced callback, never synchronously
  // in the effect body.
  useEffect(() => {
    const query = q.trim();
    if (!query) return;
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/persons/search?q=${encodeURIComponent(query)}`, { signal: ctrl.signal });
        if (res.ok) setResult({ query, hits: await res.json() });
      } catch {}
    }, 120);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q]);

  const query = q.trim();
  const hits = query ? result.hits : [];
  const loading = Boolean(query) && result.query !== query;

  const rows: Row[] = useMemo(() => {
    const lower = query.toLowerCase();
    const links = LINKS.filter((l) => !lower || l.label.toLowerCase().includes(lower));
    return [...hits.map((person) => ({ kind: "person" as const, person })), ...links.map((l) => ({ kind: "link" as const, ...l }))];
  }, [hits, query]);
  const active = Math.min(rawActive, Math.max(0, rows.length - 1));

  function go(row: Row, alt = false) {
    onOpenChange(false);
    setQ("");
    if (row.kind === "person") {
      router.push(alt ? `/tree?person=${row.person.id}` : `/persons/${row.person.id}`);
    } else {
      router.push(row.href);
    }
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive(Math.min(active + 1, rows.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive(Math.max(active - 1, 0));
    } else if (e.key === "Enter" && rows[active]) {
      e.preventDefault();
      go(rows[active], e.altKey);
    }
  }

  const firstLinkIndex = hits.length;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <DialogPrimitive.Popup
          initialFocus={inputRef}
          className="fixed left-1/2 top-[10vh] z-50 w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl outline-none transition-all duration-150 data-[ending-style]:opacity-0 data-[starting-style]:scale-[0.98] data-[starting-style]:opacity-0"
        >
          <DialogPrimitive.Title className="sr-only">Recherche</DialogPrimitive.Title>
          <div className="flex items-center gap-3 border-b border-border px-4">
            <Search className="size-4.5 shrink-0 text-muted-foreground" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Nom, prénom, nom d'usage…"
              className="h-14 w-full bg-transparent text-[15px] outline-none placeholder:text-muted-foreground"
            />
            {loading && <span className="size-4 animate-spin rounded-full border-2 border-muted border-t-primary" />}
          </div>
          <div className="max-h-[60vh] overflow-y-auto p-2">
            {query && !loading && hits.length === 0 && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                Aucune personne ne correspond à « {query} ».
              </p>
            )}
            {hits.length > 0 && (
              <div className="px-2 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                Personnes
              </div>
            )}
            {rows.map((row, i) => (
              <div key={row.kind === "person" ? row.person.id : row.href}>
                {i === firstLinkIndex && (
                  <div className="px-2 pb-1 pt-2.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
                    Aller à
                  </div>
                )}
                <button
                  onMouseEnter={() => setActive(i)}
                  onClick={() => go(row)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm",
                    i === active && "bg-muted",
                  )}
                >
                  {row.kind === "person" ? (
                    <>
                      <SexDot sex={row.person.sex} />
                      <span className="min-w-0 flex-1 truncate">
                        <span className="font-medium uppercase">{row.person.surname}</span>{" "}
                        {row.person.givenName}
                      </span>
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {row.person.birthYear ?? "?"}
                        {row.person.isLiving ? "" : ` – ${row.person.deathYear ?? "?"}`}
                      </span>
                    </>
                  ) : (
                    <>
                      <row.icon className="size-4 text-muted-foreground" />
                      <span className="flex-1">{row.label}</span>
                      <ArrowRight className="size-3.5 text-muted-foreground" />
                    </>
                  )}
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-4 border-t border-border bg-muted/40 px-4 py-2 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="size-3" /> ouvrir la fiche
            </span>
            <span>⌥ + ↵ voir dans l&apos;arbre</span>
            <span className="ml-auto">Échap pour fermer</span>
          </div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
