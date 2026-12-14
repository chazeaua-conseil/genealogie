"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Crosshair,
  ExternalLink,
  Home,
  Maximize,
  Minus,
  Pencil,
  Plus,
  Search,
  Star,
  UserPlus,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { computeLayout, Graph, CARD_H, CARD_W, type GraphData, type ViewMode, type Relation } from "@/lib/tree-layout";
import { normalizeSearch } from "@/lib/person-display";
import { PersonCard, PlaceholderCard } from "./tree-card";
import { FanChart } from "./fan-chart";
import { QuickAddDialog, type QuickAddTarget } from "@/components/person/quick-add-dialog";
import { setRootPerson } from "@/app/trees/actions";

type Mode = ViewMode | "fan";
type Transform = { x: number; y: number; k: number };

const MODES: Array<{ value: Mode; label: string }> = [
  { value: "family", label: "Famille" },
  { value: "ancestors", label: "Ascendance" },
  { value: "descendants", label: "Descendance" },
  { value: "fan", label: "Éventail" },
];

const DEFAULT_GENS: Record<Mode, { up: number; down: number }> = {
  family: { up: 3, down: 2 },
  ancestors: { up: 4, down: 0 },
  descendants: { up: 0, down: 3 },
  fan: { up: 5, down: 0 },
};

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

export function TreeViewer({
  data,
  initialFocus,
  initialMode = "family",
  rootId,
  canEdit,
}: {
  data: GraphData;
  initialFocus: string;
  initialMode?: Mode;
  rootId: string | null;
  canEdit: boolean;
}) {
  const graph = useMemo(() => new Graph(data), [data]);
  const [focus, setFocus] = useState(initialFocus);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [gens, setGens] = useState(DEFAULT_GENS[initialMode]);
  const [selected, setSelected] = useState<string | null>(null);
  const [quickAdd, setQuickAdd] = useState<QuickAddTarget | null>(null);
  const [t, setT] = useState<Transform>({ x: 0, y: 0, k: 1 });
  const [animate, setAnimate] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const panelOpen = useRef(false);
  useEffect(() => {
    panelOpen.current = selected !== null;
  }, [selected]);

  // Keep the URL shareable without a server round trip.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("person", focus);
    url.searchParams.set("view", mode);
    window.history.replaceState(null, "", url);
  }, [focus, mode]);

  const layout = useMemo(
    () => (mode === "fan" ? null : computeLayout(graph, focus, mode, { up: gens.up, down: gens.down, placeholders: canEdit })),
    [graph, focus, mode, gens, canEdit],
  );

  const rendered = useMemo(() => {
    const s = new Set<string>();
    layout?.nodes.forEach((n) => n.kind === "person" && s.add(n.personId));
    return s;
  }, [layout]);

  // ---------------------------------------------------------------- fit
  const fit = useCallback(
    (smooth = true) => {
      const vp = viewport.current;
      if (!vp) return;
      // Leave room for the side panel docked on the right (desktop).
      const panel = panelOpen.current && vp.clientWidth >= 640 ? 336 : 0;
      const W = vp.clientWidth - panel;
      const H = vp.clientHeight;
      let bw: number, bh: number, bx: number, by: number;
      if (layout) {
        const b = layout.bounds;
        bw = b.maxX - b.minX;
        bh = b.maxY - b.minY;
        bx = b.minX;
        by = b.minY;
      } else {
        const el = content.current?.firstElementChild as SVGSVGElement | null;
        bw = el?.width.baseVal.value ?? 800;
        bh = el?.height.baseVal.value ?? 600;
        bx = 0;
        by = 0;
      }
      const pad = W < 640 ? 16 : 48;
      const k = clamp(Math.min((W - pad * 2) / bw, (H - pad * 2) / bh), 0.2, 1.15);
      setAnimate(smooth);
      // A tree too big to read once fitted is centred on the focus person
      // at a legible zoom instead; the user pans from there.
      const minReadable = W < 640 ? 0.55 : 0.45;
      if (layout && k < minReadable) {
        const kk = W < 640 ? 0.7 : 0.8;
        setT({ k: kk, x: W / 2 - layout.focus.x * kk, y: H / 2 - layout.focus.y * kk });
        return;
      }
      setT({ k, x: (W - bw * k) / 2 - bx * k, y: (H - bh * k) / 2 - by * k });
    },
    [layout],
  );

  useLayoutEffect(() => {
    fit(true);
  }, [fit, focus, mode, gens]);

  useEffect(() => {
    const onResize = () => fit(false);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [fit]);

  // ---------------------------------------------------------------- pan / zoom
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number; k: number; cx: number; cy: number; tx: number; ty: number } | null>(null);

  function zoomAt(factor: number, cx: number, cy: number, smooth = false) {
    setAnimate(smooth);
    setT((prev) => {
      const k = clamp(prev.k * factor, 0.15, 2.5);
      const f = k / prev.k;
      return { k, x: cx - (cx - prev.x) * f, y: cy - (cy - prev.y) * f };
    });
  }

  useEffect(() => {
    const vp = viewport.current;
    if (!vp) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      const rect = vp!.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) {
        zoomAt(Math.exp(-e.deltaY * 0.01), e.clientX - rect.left, e.clientY - rect.top);
      } else {
        setAnimate(false);
        setT((p) => ({ ...p, x: p.x - e.deltaX, y: p.y - e.deltaY }));
      }
    }
    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, []);

  function onPointerDown(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("[data-card],[data-ui]")) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setAnimate(false);
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const rect = viewport.current!.getBoundingClientRect();
      pinch.current = {
        d: Math.hypot(a.x - b.x, a.y - b.y),
        k: t.k,
        cx: (a.x + b.x) / 2 - rect.left,
        cy: (a.y + b.y) / 2 - rect.top,
        tx: t.x,
        ty: t.y,
      };
      drag.current = null;
    } else {
      drag.current = { x: e.clientX, y: e.clientY, tx: t.x, ty: t.y, moved: false };
    }
  }
  function onPointerMove(e: React.PointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch.current && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const p = pinch.current;
      const k = clamp((p.k * Math.hypot(a.x - b.x, a.y - b.y)) / p.d, 0.15, 2.5);
      const f = k / p.k;
      setT({ k, x: p.cx - (p.cx - p.tx) * f, y: p.cy - (p.cy - p.ty) * f });
    } else if (drag.current) {
      const d = drag.current;
      if (Math.abs(e.clientX - d.x) + Math.abs(e.clientY - d.y) > 3) d.moved = true;
      setT((prev) => ({ ...prev, x: d.tx + e.clientX - d.x, y: d.ty + e.clientY - d.y }));
    }
  }
  function onPointerUp(e: React.PointerEvent) {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) drag.current = null;
  }

  function zoomButton(factor: number) {
    const vp = viewport.current!;
    zoomAt(factor, vp.clientWidth / 2, vp.clientHeight / 2, true);
  }

  // ---------------------------------------------------------------- actions
  const refocus = useCallback((id: string) => {
    setFocus(id);
    setSelected(id);
  }, []);

  function changeMode(m: Mode) {
    setMode(m);
    setGens(DEFAULT_GENS[m]);
  }

  function openAdd(relation: Relation, anchorId: string, familyId?: string) {
    const a = graph.get(anchorId);
    if (!a) return;
    const unions = graph.unions(anchorId).map((u) => {
      const partner = graph.get(u.partner);
      return {
        familyId: u.family.id,
        label: partner ? `avec ${[partner.g, partner.s].filter(Boolean).join(" ")}` : "Autre parent inconnu",
      };
    });
    setQuickAdd({
      anchorId,
      anchorName: [a.g, a.s].filter(Boolean).join(" ") || "(sans nom)",
      anchorSurname: a.s,
      anchorSex: a.x === "M" ? "MALE" : a.x === "F" ? "FEMALE" : "UNKNOWN",
      relation,
      unions,
      familyId,
    });
  }

  const sel = graph.get(selected);
  const maxUp = mode === "fan" ? 8 : 8;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border bg-background px-3 py-2 sm:px-5">
        <div className="inline-flex rounded-lg border border-border bg-muted/60 p-0.5 text-sm" role="tablist">
          {MODES.map((m) => (
            <button
              key={m.value}
              role="tab"
              aria-selected={mode === m.value}
              onClick={() => changeMode(m.value)}
              className={cn(
                "rounded-md px-3 py-1.5 font-medium transition-colors",
                mode === m.value ? "bg-background text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 text-sm">
          {mode !== "descendants" && (
            <Stepper
              icon={<ArrowUpToLine className="size-3.5" />}
              label="Ascendants"
              value={gens.up}
              min={mode === "family" ? 0 : 1}
              max={maxUp}
              onChange={(up) => setGens((g) => ({ ...g, up }))}
            />
          )}
          {(mode === "family" || mode === "descendants") && (
            <Stepper
              icon={<ArrowDownToLine className="size-3.5" />}
              label="Descendants"
              value={gens.down}
              min={mode === "family" ? 0 : 1}
              max={8}
              onChange={(down) => setGens((g) => ({ ...g, down }))}
            />
          )}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <TreeSearch graph={graph} onPick={refocus} />
          {rootId && rootId !== focus && (
            <button
              onClick={() => refocus(rootId)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm font-medium hover:bg-muted"
            >
              <Home className="size-3.5" /> Moi
            </button>
          )}
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={viewport}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className="canvas-dots relative min-h-[420px] flex-1 cursor-grab touch-none overflow-hidden active:cursor-grabbing"
      >
        <div
          ref={content}
          className={cn("absolute left-0 top-0 origin-top-left", animate && "transition-transform duration-500 ease-out")}
          style={{ transform: `translate(${t.x}px, ${t.y}px) scale(${t.k})` }}
          onTransitionEnd={() => setAnimate(false)}
        >
          {mode === "fan" ? (
            <FanChart graph={graph} focusId={focus} generations={gens.up} selectedId={selected} onSelect={setSelected} onFocus={refocus} />
          ) : (
            layout && (
              <>
                <svg
                  className="pointer-events-none absolute overflow-visible"
                  style={{ left: 0, top: 0 }}
                  width={1}
                  height={1}
                >
                  {layout.edges.map((e) => (
                    <path
                      key={e.key}
                      d={e.d}
                      fill="none"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={cn(
                        e.kind === "parent" ? "stroke-foreground/25" : "stroke-primary/50",
                      )}
                      strokeWidth={e.kind === "parent" ? 1.5 : 2}
                      strokeDasharray={e.kind === "divorced" ? "4 4" : undefined}
                    />
                  ))}
                </svg>
                {layout.nodes.map((n) => {
                  if (n.kind === "placeholder") {
                    return (
                      <PlaceholderCard
                        key={n.key}
                        x={n.x}
                        y={n.y}
                        relation={n.relation}
                        onClick={() => openAdd(n.relation, n.anchorId, n.familyId)}
                      />
                    );
                  }
                  const p = graph.get(n.personId)!;
                  const par = graph.parents(p.id);
                  const moreUp =
                    n.role !== "focus" &&
                    ((par.father !== null && !rendered.has(par.father)) || (par.mother !== null && !rendered.has(par.mother)));
                  const moreDown =
                    n.role !== "focus" &&
                    n.role !== "ancestor" &&
                    graph.unions(p.id).some((u) => u.family.c.some((c) => !rendered.has(c)));
                  return (
                    <PersonCard
                      key={n.key}
                      p={p}
                      x={n.x}
                      y={n.y}
                      focus={n.personId === focus && n.role === "focus"}
                      selected={n.personId === selected}
                      isRoot={n.personId === rootId}
                      moreUp={moreUp}
                      moreDown={moreDown}
                      onSelect={setSelected}
                      onFocus={refocus}
                    />
                  );
                })}
              </>
            )
          )}
        </div>

        {/* Zoom controls */}
        <div data-ui className="absolute bottom-4 left-4 flex flex-col overflow-hidden rounded-xl border border-border bg-background shadow-md">
          <IconBtn label="Zoom avant" onClick={() => zoomButton(1.25)}>
            <Plus />
          </IconBtn>
          <IconBtn label="Zoom arrière" onClick={() => zoomButton(0.8)}>
            <Minus />
          </IconBtn>
          <IconBtn label="Ajuster à l'écran" onClick={() => fit(true)}>
            <Maximize />
          </IconBtn>
        </div>
        <div data-ui className="pointer-events-none absolute bottom-4 left-1/2 hidden -translate-x-1/2 rounded-full bg-background/80 px-3 py-1 text-[11px] text-muted-foreground shadow-sm backdrop-blur md:block">
          Glisser pour déplacer · ⌘/Ctrl + molette ou pincer pour zoomer · double-clic pour centrer
        </div>

        {/* Side panel */}
        {sel && (
          <aside
            data-ui
            className="absolute inset-x-2 bottom-2 z-10 max-h-[55%] overflow-y-auto rounded-2xl border border-border bg-background shadow-xl sm:inset-x-auto sm:bottom-auto sm:right-4 sm:top-4 sm:w-80"
          >
            <PersonPanel
              graph={graph}
              id={sel.id}
              isFocus={sel.id === focus}
              isRoot={sel.id === rootId}
              canEdit={canEdit}
              onClose={() => setSelected(null)}
              onFocus={refocus}
              onSelect={setSelected}
              onAdd={openAdd}
            />
          </aside>
        )}
      </div>

      <QuickAddDialog target={quickAdd} onOpenChange={(o) => !o && setQuickAdd(null)} onDone={(id) => setSelected(id)} />
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-9 items-center justify-center border-b border-border text-muted-foreground transition-colors last:border-0 hover:bg-muted hover:text-foreground [&_svg]:size-4"
    >
      {children}
    </button>
  );
}

function Stepper({
  icon,
  label,
  value,
  min,
  max,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="inline-flex h-8 items-center rounded-lg border border-border" title={`${label} : ${value} génération(s)`}>
      <span className="hidden items-center gap-1.5 pl-2.5 pr-1 text-xs text-muted-foreground sm:inline-flex">
        {icon}
        {label}
      </span>
      <button
        aria-label={`Moins de ${label.toLowerCase()}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40"
      >
        <Minus className="size-3.5" />
      </button>
      <span className="w-4 text-center text-sm font-semibold tabular-nums">{value}</span>
      <button
        aria-label={`Plus de ${label.toLowerCase()}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40"
      >
        <Plus className="size-3.5" />
      </button>
    </div>
  );
}

/** Instant search inside the loaded tree (no server call). */
function TreeSearch({ graph, onPick }: { graph: Graph; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const results = useMemo(() => {
    const tokens = normalizeSearch(q).split(/\s+/).filter(Boolean);
    if (!tokens.length) return [];
    const out = [];
    for (const p of graph.persons.values()) {
      const hay = normalizeSearch([p.g, p.s, p.m].filter(Boolean).join(" "));
      if (tokens.every((t) => hay.includes(t))) out.push(p);
      if (out.length >= 8) break;
    }
    return out;
  }, [q, graph]);

  return (
    <div className="relative">
      <div className="flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-2.5">
        <Search className="size-3.5 text-muted-foreground" />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results[0]) {
              onPick(results[0].id);
              setQ("");
              setOpen(false);
            }
          }}
          placeholder="Trouver dans l'arbre"
          className="w-28 bg-transparent text-sm outline-none placeholder:text-muted-foreground sm:w-40"
        />
      </div>
      {open && results.length > 0 && (
        <ul className="absolute right-0 z-20 mt-1 w-72 overflow-hidden rounded-xl border border-border bg-popover p-1 shadow-xl">
          {results.map((p) => (
            <li key={p.id}>
              <button
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  onPick(p.id);
                  setQ("");
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm hover:bg-muted"
              >
                <span className={cn("size-2 rounded-full", p.x === "M" ? "bg-male" : p.x === "F" ? "bg-female" : "bg-muted-foreground/40")} />
                <span className="min-w-0 flex-1 truncate">
                  <span className="font-medium uppercase">{p.s}</span> {p.g}
                </span>
                <span className="text-xs tabular-nums text-muted-foreground">{p.b ?? ""}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PersonPanel({
  graph,
  id,
  isFocus,
  isRoot,
  canEdit,
  onClose,
  onFocus,
  onSelect,
  onAdd,
}: {
  graph: Graph;
  id: string;
  isFocus: boolean;
  isRoot: boolean;
  canEdit: boolean;
  onClose: () => void;
  onFocus: (id: string) => void;
  onSelect: (id: string) => void;
  onAdd: (r: Relation, anchorId: string) => void;
}) {
  const p = graph.get(id)!;
  const { father, mother } = graph.parents(id);
  const unions = graph.unions(id);
  const siblings = graph.siblings(id);
  const name = [p.g, p.s].filter(Boolean).join(" ") || "(sans nom)";

  return (
    <div>
      <div className="relative border-b border-border p-4">
        <button
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-2 top-2 inline-flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>
        <div className="flex items-center gap-3 pr-6">
          {p.ph ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={p.ph} alt="" referrerPolicy="no-referrer" className="size-14 rounded-full object-cover" />
          ) : (
            <span
              className={cn(
                "inline-flex size-14 shrink-0 items-center justify-center rounded-full font-heading text-lg font-semibold",
                p.x === "M" ? "bg-male/12 text-male" : p.x === "F" ? "bg-female/12 text-female" : "bg-muted text-muted-foreground",
              )}
            >
              {(p.g?.[0] ?? "") + (p.s?.[0] ?? "") || "?"}
            </span>
          )}
          <div className="min-w-0">
            <h2 className="font-heading text-lg font-semibold leading-tight">{name}</h2>
            {p.m && <p className="text-xs text-muted-foreground">nom d&apos;usage {p.m}</p>}
            {p.o && <p className="text-xs capitalize text-muted-foreground">{p.o}</p>}
          </div>
        </div>
        <dl className="mt-3 space-y-1 text-sm">
          <div className="flex gap-2">
            <dt className="w-16 shrink-0 text-muted-foreground">Naissance</dt>
            <dd className="min-w-0">
              {p.b ?? "—"}
              {p.bp && <span className="text-muted-foreground"> · {p.bp}</span>}
            </dd>
          </div>
          {!p.l && (
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-muted-foreground">Décès</dt>
              <dd className="min-w-0">
                {p.d ?? "—"}
                {p.dp && <span className="text-muted-foreground"> · {p.dp}</span>}
              </dd>
            </div>
          )}
        </dl>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <Link
            href={`/persons/${p.id}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <ExternalLink className="size-3.5" /> Fiche
          </Link>
          {!isFocus && (
            <button
              onClick={() => onFocus(p.id)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              <Crosshair className="size-3.5" /> Centrer
            </button>
          )}
          {canEdit && (
            <Link
              href={`/persons/${p.id}/edit`}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium hover:bg-muted"
            >
              <Pencil className="size-3.5" /> Modifier
            </Link>
          )}
          {canEdit && !isRoot && (
            <button
              onClick={() => setRootPerson(p.id)}
              title="Définir comme personne de référence"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border px-2.5 text-sm font-medium hover:bg-muted"
            >
              <Star className="size-3.5" /> C&apos;est moi
            </button>
          )}
        </div>
      </div>

      <div className="space-y-3 p-3">
        <Section title="Parents">
          {father && <Rel graph={graph} onSelect={onSelect} onFocus={onFocus} pid={father} />}
          {mother && <Rel graph={graph} onSelect={onSelect} onFocus={onFocus} pid={mother} />}
          {!father && !mother && <Empty>Parents inconnus</Empty>}
        </Section>
        {unions.length > 0 && (
          <Section title="Conjoints & enfants">
            {unions.map((u) => (
              <div key={u.family.id} className="space-y-0.5">
                {u.partner ? <Rel graph={graph} onSelect={onSelect} onFocus={onFocus} pid={u.partner} label={u.family.my ? `x ${u.family.my}` : undefined} /> : <Empty>Conjoint inconnu</Empty>}
                <div className="ml-4 border-l border-border pl-1.5">
                  {graph.childrenOf(u.family).map((c) => (
                    <Rel key={c} graph={graph} onSelect={onSelect} onFocus={onFocus} pid={c} />
                  ))}
                </div>
              </div>
            ))}
          </Section>
        )}
        {siblings.length > 0 && (
          <Section title={`Frères et sœurs (${siblings.length})`}>
            {siblings.map((s) => (
              <Rel key={s} graph={graph} onSelect={onSelect} onFocus={onFocus} pid={s} />
            ))}
          </Section>
        )}
        {canEdit && (
          <Section title="Ajouter un proche">
            <div className="grid grid-cols-2 gap-1.5 px-1 pb-1">
              {!father && <AddBtn onClick={() => onAdd("father", p.id)}>Père</AddBtn>}
              {!mother && <AddBtn onClick={() => onAdd("mother", p.id)}>Mère</AddBtn>}
              <AddBtn onClick={() => onAdd("spouse", p.id)}>Conjoint</AddBtn>
              <AddBtn onClick={() => onAdd("child", p.id)}>Enfant</AddBtn>
              <AddBtn onClick={() => onAdd("sibling", p.id)}>Frère / sœur</AddBtn>
            </div>
          </Section>
        )}
      </div>
    </div>
  );
}

function Rel({
  graph,
  pid,
  label,
  onSelect,
  onFocus,
}: {
  graph: Graph;
  pid: string;
  label?: string;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
}) {
  const r = graph.get(pid);
  if (!r) return null;
  return (
    <button
      onClick={() => onSelect(pid)}
      onDoubleClick={() => onFocus(pid)}
      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-muted"
    >
      <span className={cn("size-2 shrink-0 rounded-full", r.x === "M" ? "bg-male" : r.x === "F" ? "bg-female" : "bg-muted-foreground/40")} />
      <span className="min-w-0 flex-1 truncate">
        {r.g} <span className="uppercase">{r.s}</span>
      </span>
      <span className="text-xs tabular-nums text-muted-foreground">{label ?? r.b ?? ""}</span>
    </button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="px-2 py-1 text-sm italic text-muted-foreground">{children}</p>;
}

function AddBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-border px-2.5 text-sm text-muted-foreground transition-colors hover:border-primary hover:bg-brand-subtle/50 hover:text-accent-foreground"
    >
      <UserPlus className="size-3.5" />
      {children}
    </button>
  );
}

export { CARD_H, CARD_W };
