"use client";

import { memo } from "react";
import { ChevronDown, ChevronUp, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { CARD_H, CARD_W, type GPerson, type Relation } from "@/lib/tree-layout";

const RELATION_LABEL: Record<Relation, string> = {
  father: "Ajouter le père",
  mother: "Ajouter la mère",
  spouse: "Ajouter un conjoint",
  child: "Ajouter un enfant",
  sibling: "Ajouter un frère / sœur",
};

export const PersonCard = memo(function PersonCard({
  p,
  x,
  y,
  focus,
  selected,
  isRoot,
  moreUp,
  moreDown,
  onSelect,
  onFocus,
}: {
  p: GPerson;
  x: number;
  y: number;
  focus: boolean;
  selected: boolean;
  isRoot: boolean;
  moreUp: boolean;
  moreDown: boolean;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
}) {
  const years = p.b || p.d ? `${p.b ?? "?"}${p.l ? "" : ` – ${p.d ?? "?"}`}` : p.l ? "Vivant(e)" : "";
  const place = p.bp ?? p.dp;
  return (
    <div
      data-card
      style={{ left: x, top: y, width: CARD_W, height: CARD_H }}
      className="group absolute"
    >
      {moreUp && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onFocus(p.id);
          }}
          title="Afficher ses ancêtres"
          className="absolute -top-3 left-1/2 z-10 inline-flex size-6 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition-colors hover:border-primary hover:text-primary"
        >
          <ChevronUp className="size-3.5" />
        </button>
      )}
      <button
        type="button"
        onClick={() => onSelect(p.id)}
        onDoubleClick={() => onFocus(p.id)}
        className={cn(
          "relative flex size-full items-center gap-2.5 overflow-hidden rounded-xl border bg-card pl-3.5 pr-2.5 text-left shadow-sm transition-all",
          "hover:-translate-y-px hover:shadow-md",
          focus ? "border-primary ring-2 ring-primary/25" : "border-border",
          selected && !focus && "border-foreground/40 ring-2 ring-foreground/10",
          p.l ? "" : "",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-0 left-0 w-1",
            p.x === "M" ? "bg-male" : p.x === "F" ? "bg-female" : "bg-muted-foreground/30",
          )}
        />
        {p.ph ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={p.ph} alt="" referrerPolicy="no-referrer" className="size-11 shrink-0 rounded-full object-cover" draggable={false} />
        ) : (
          <span
            className={cn(
              "inline-flex size-11 shrink-0 items-center justify-center rounded-full font-heading text-[15px] font-semibold",
              p.x === "M" ? "bg-male/12 text-male" : p.x === "F" ? "bg-female/12 text-female" : "bg-muted text-muted-foreground",
            )}
          >
            {(p.g?.[0] ?? "") + (p.s?.[0] ?? "") || "?"}
          </span>
        )}
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-semibold">{p.g ?? "—"}</span>
          <span className="block truncate text-[12px] font-medium uppercase tracking-wide text-foreground/75">
            {p.s ?? ""}
          </span>
          <span className="mt-0.5 block truncate text-[11px] tabular-nums text-muted-foreground">
            {years}
            {place && <span className="text-muted-foreground/80"> · {place}</span>}
          </span>
        </span>
        {isRoot && (
          <span className="absolute right-1.5 top-1.5 rounded bg-brand-subtle px-1 text-[9px] font-semibold uppercase tracking-wider text-accent-foreground">
            Moi
          </span>
        )}
      </button>
      {moreDown && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onFocus(p.id);
          }}
          title="Afficher sa descendance"
          className="absolute -bottom-3 left-1/2 z-10 inline-flex size-6 -translate-x-1/2 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition-colors hover:border-primary hover:text-primary"
        >
          <ChevronDown className="size-3.5" />
        </button>
      )}
    </div>
  );
});

export function PlaceholderCard({
  x,
  y,
  relation,
  onClick,
  disabled,
}: {
  x: number;
  y: number;
  relation: Relation;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      data-card
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{ left: x, top: y, width: CARD_W, height: CARD_H }}
      className="absolute flex items-center justify-center gap-2 rounded-xl border border-dashed border-foreground/20 bg-background/60 text-[13px] font-medium text-muted-foreground transition-colors hover:border-primary hover:bg-brand-subtle/60 hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-60"
    >
      <Plus className="size-4" />
      {RELATION_LABEL[relation]}
    </button>
  );
}
