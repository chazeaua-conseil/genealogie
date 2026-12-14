/**
 * Layout engine of the interactive tree. Pure functions, no React, no DB:
 * runs in the browser on the compact graph sent by loadTreeGraph.
 *
 * Coordinates are in "canvas" pixels, y growing downward. Generation 0 (the
 * focus person) sits on row 0, ancestors on negative rows, descendants on
 * positive rows.
 */

export type GPerson = {
  id: string;
  g: string | null; // prénoms
  s: string | null; // nom
  m: string | null; // nom d'usage
  x: "M" | "F" | "U"; // sexe
  l: boolean; // vivant
  b: string | null; // année de naissance (étiquette : "1850", "~1850")
  d: string | null; // année de décès
  bp: string | null; // lieu de naissance
  dp: string | null; // lieu de décès
  o: string | null; // profession
  ph: string | null; // photo (vignette)
};

export type GFamily = {
  id: string;
  a: string | null;
  b: string | null;
  c: string[];
  my: string | null; // année de mariage
  dv: boolean; // divorcé
};

export type GraphData = { persons: GPerson[]; families: GFamily[] };

export type Relation = "father" | "mother" | "spouse" | "child" | "sibling";

export type LNode =
  | { key: string; kind: "person"; personId: string; x: number; y: number; role: "focus" | "ancestor" | "descendant" | "spouse" | "sibling" }
  | { key: string; kind: "placeholder"; relation: Relation; anchorId: string; x: number; y: number; familyId?: string };

export type LEdge = { key: string; d: string; kind: "parent" | "couple" | "divorced" };

export type Layout = {
  nodes: LNode[];
  edges: LEdge[];
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  focus: { x: number; y: number };
};

export const CARD_W = 200;
export const CARD_H = 78;
const HG = 22; // gap between sibling subtrees
const SG = 16; // gap between spouses
const VG = 66; // gap between generations
const ROW = CARD_H + VG;

const yearNum = (label: string | null) => (label ? Number.parseInt(label.replace(/[^0-9]/g, ""), 10) || null : null);

export class Graph {
  persons = new Map<string, GPerson>();
  families = new Map<string, GFamily>();
  private childOf = new Map<string, GFamily>();
  private spouseOf = new Map<string, GFamily[]>();

  constructor(data: GraphData) {
    for (const p of data.persons) this.persons.set(p.id, p);
    for (const f of data.families) {
      this.families.set(f.id, f);
      for (const c of f.c) if (!this.childOf.has(c)) this.childOf.set(c, f);
      for (const s of [f.a, f.b]) {
        if (!s) continue;
        if (!this.spouseOf.has(s)) this.spouseOf.set(s, []);
        this.spouseOf.get(s)!.push(f);
      }
    }
    // Unions in chronological order of marriage, then of first child.
    for (const list of this.spouseOf.values()) {
      list.sort((f1, f2) => (yearNum(f1.my) ?? this.firstChildYear(f1)) - (yearNum(f2.my) ?? this.firstChildYear(f2)));
    }
  }

  private firstChildYear(f: GFamily) {
    const ys = f.c.map((c) => yearNum(this.persons.get(c)?.b ?? null)).filter((y): y is number => y !== null);
    return ys.length ? Math.min(...ys) : 9999;
  }

  get(id: string | null | undefined) {
    return id ? this.persons.get(id) : undefined;
  }

  birthFamily(id: string) {
    return this.childOf.get(id);
  }

  /** Father / mother, using sex to order the two spouses when known. */
  parents(id: string): { family?: GFamily; father: string | null; mother: string | null } {
    const f = this.childOf.get(id);
    if (!f) return { father: null, mother: null };
    let [father, mother] = [f.a, f.b];
    const pa = this.get(f.a);
    const pb = this.get(f.b);
    if (pa?.x === "F" || pb?.x === "M") [father, mother] = [f.b, f.a];
    return { family: f, father, mother };
  }

  unions(id: string): Array<{ family: GFamily; partner: string | null }> {
    return (this.spouseOf.get(id) ?? []).map((family) => ({
      family,
      partner: family.a === id ? family.b : family.a,
    }));
  }

  childrenOf(f: GFamily): string[] {
    return [...f.c]
      .filter((c) => this.persons.has(c))
      .sort((c1, c2) => (yearNum(this.get(c1)!.b) ?? 9999) - (yearNum(this.get(c2)!.b) ?? 9999));
  }

  siblings(id: string): string[] {
    const f = this.childOf.get(id);
    return f ? this.childrenOf(f).filter((c) => c !== id) : [];
  }

  /** Number of known ancestor generations above `id` (0 = no parents). */
  ancestorDepth(id: string, guard = 0): number {
    if (guard > 40) return 0;
    const { father, mother } = this.parents(id);
    const ds = [father, mother].filter(Boolean).map((p) => 1 + this.ancestorDepth(p!, guard + 1));
    return ds.length ? Math.max(...ds) : 0;
  }
}

// ---------------------------------------------------------------------------
// Ancestors (binary tree growing upward)
// ---------------------------------------------------------------------------

type AncNode = {
  personId: string | null;
  placeholder?: { relation: Relation; anchorId: string };
  father?: AncNode;
  mother?: AncNode;
  width: number;
  cx: number;
  gen: number;
};

function buildAnc(g: Graph, id: string, depth: number, gen: number, placeholders: boolean, seen: Set<string>): AncNode {
  const node: AncNode = { personId: id, width: CARD_W, cx: 0, gen };
  if (depth <= 0 || seen.has(id)) return node;
  seen.add(id);
  const { father, mother } = g.parents(id);
  const showHoles = placeholders && (gen === 0 || father !== null || mother !== null);
  const mk = (pid: string | null, relation: Relation): AncNode | undefined => {
    if (pid) return buildAnc(g, pid, depth - 1, gen + 1, placeholders, seen);
    if (showHoles) return { personId: null, placeholder: { relation, anchorId: id }, width: CARD_W, cx: 0, gen: gen + 1 };
    return undefined;
  };
  node.father = mk(father, "father");
  node.mother = mk(mother, "mother");
  const w = (node.father?.width ?? 0) + (node.father && node.mother ? HG : 0) + (node.mother?.width ?? 0);
  node.width = Math.max(CARD_W, w);
  return node;
}

function placeAnc(n: AncNode, left: number) {
  if (!n.father && !n.mother) {
    n.cx = left + n.width / 2;
    return;
  }
  const inner = (n.father?.width ?? 0) + (n.father && n.mother ? HG : 0) + (n.mother?.width ?? 0);
  let x = left + (n.width - inner) / 2;
  if (n.father) {
    placeAnc(n.father, x);
    x += n.father.width + HG;
  }
  if (n.mother) placeAnc(n.mother, x);
  const centers = [n.father?.cx, n.mother?.cx].filter((v): v is number => v !== undefined);
  n.cx = centers.reduce((a, b) => a + b, 0) / centers.length;
}

function shiftAnc(n: AncNode, dx: number) {
  n.cx += dx;
  if (n.father) shiftAnc(n.father, dx);
  if (n.mother) shiftAnc(n.mother, dx);
}

/** Rounded orthogonal path through the given points. */
function path(points: Array<[number, number]>, r = 10): string {
  if (points.length < 2) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1];
    const [x, y] = points[i];
    const [nx, ny] = points[i + 1];
    const r1 = Math.min(r, Math.hypot(x - px, y - py) / 2, Math.hypot(nx - x, ny - y) / 2);
    const ax = x - Math.sign(x - px) * r1;
    const ay = y - Math.sign(y - py) * r1;
    const bx = x + Math.sign(nx - x) * r1;
    const by = y + Math.sign(ny - y) * r1;
    d += ` L ${ax} ${ay} Q ${x} ${y} ${bx} ${by}`;
  }
  const last = points[points.length - 1];
  return d + ` L ${last[0]} ${last[1]}`;
}

function emitAnc(g: Graph, n: AncNode, nodes: LNode[], edges: LEdge[], skipSelf: boolean, extraChildren: number[] = []) {
  const y = -n.gen * ROW;
  if (!skipSelf) {
    if (n.personId) {
      nodes.push({ key: `a-${n.personId}-${n.gen}`, kind: "person", personId: n.personId, x: n.cx - CARD_W / 2, y, role: n.gen === 0 ? "focus" : "ancestor" });
    } else if (n.placeholder) {
      nodes.push({ key: `p-${n.placeholder.anchorId}-${n.placeholder.relation}`, kind: "placeholder", ...n.placeholder, x: n.cx - CARD_W / 2, y });
    }
  }
  const parents = [n.father, n.mother].filter((p): p is AncNode => Boolean(p));
  if (!parents.length) return;

  const parentBottom = y - VG; // bottom edge of the parents' row
  const joinY = parentBottom + VG / 2;
  const childTops = [n.cx, ...extraChildren];
  const xs = [...parents.map((p) => p.cx), ...childTops];
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const real = parents.filter((p) => p.personId);

  // Couple link between father and mother.
  if (n.father?.personId && n.mother?.personId) {
    const fam = g.birthFamily(n.personId!);
    edges.push({
      key: `c-${n.personId}`,
      kind: fam?.dv ? "divorced" : "couple",
      d: `M ${n.father.cx + CARD_W / 2} ${parentBottom - CARD_H / 2} L ${n.mother.cx - CARD_W / 2} ${parentBottom - CARD_H / 2}`,
    });
  }
  for (const p of parents) {
    edges.push({ key: `pu-${n.personId}-${p.cx}`, kind: "parent", d: `M ${p.cx} ${parentBottom} L ${p.cx} ${joinY}` });
  }
  edges.push({ key: `bar-${n.personId}`, kind: "parent", d: `M ${minX} ${joinY} L ${maxX} ${joinY}` });
  for (const cx of childTops) {
    edges.push({ key: `pd-${n.personId}-${cx}`, kind: "parent", d: `M ${cx} ${joinY} L ${cx} ${y}` });
  }
  void real;
  for (const p of parents) emitAnc(g, p, nodes, edges, false);
}

// ---------------------------------------------------------------------------
// Descendants (units = person + partners, children below)
// ---------------------------------------------------------------------------

type DescNode = {
  personId: string;
  partners: Array<{ familyId: string; partnerId: string | null; divorced: boolean }>;
  groups: Array<{ familyId: string; kids: DescNode[] }>;
  width: number;
  unitWidth: number;
  x: number; // left of the person's own card
  gen: number;
};

function buildDesc(g: Graph, id: string, depth: number, gen: number, seen: Set<string>): DescNode {
  const unions = g.unions(id);
  const partners = unions.map((u) => ({ familyId: u.family.id, partnerId: u.partner, divorced: u.family.dv }));
  const shown = partners.filter((p) => p.partnerId);
  const unitWidth = CARD_W + shown.length * (CARD_W + SG);
  const node: DescNode = { personId: id, partners, groups: [], width: unitWidth, unitWidth, x: 0, gen };
  if (depth <= 0 || seen.has(id)) return node;
  seen.add(id);
  for (const u of unions) {
    const kids = g.childrenOf(u.family).map((c) => buildDesc(g, c, depth - 1, gen + 1, seen));
    if (kids.length) node.groups.push({ familyId: u.family.id, kids });
  }
  const all = node.groups.flatMap((gr) => gr.kids);
  const kidsWidth = all.reduce((s, k) => s + k.width, 0) + Math.max(0, all.length - 1) * HG;
  node.width = Math.max(unitWidth, kidsWidth);
  return node;
}

function placeDesc(n: DescNode, left: number) {
  const all = n.groups.flatMap((gr) => gr.kids);
  const kidsWidth = all.reduce((s, k) => s + k.width, 0) + Math.max(0, all.length - 1) * HG;
  let kx = left + (n.width - kidsWidth) / 2;
  for (const k of all) {
    placeDesc(k, kx);
    kx += k.width + HG;
  }
  if (all.length) {
    // Center the couple over the children's own cards.
    const first = all[0].x + CARD_W / 2;
    const last = all[all.length - 1].x + CARD_W / 2;
    const mid = (first + last) / 2;
    const ux = mid - n.unitWidth / 2;
    n.x = Math.min(Math.max(ux, left), left + n.width - n.unitWidth);
  } else {
    n.x = left + (n.width - n.unitWidth) / 2;
  }
}

function emitDesc(g: Graph, n: DescNode, nodes: LNode[], edges: LEdge[], opts: { skipSelf?: boolean; placeholders: boolean }) {
  const y = n.gen * ROW;
  if (!opts.skipSelf) {
    nodes.push({ key: `d-${n.personId}-${n.gen}`, kind: "person", personId: n.personId, x: n.x, y, role: n.gen === 0 ? "focus" : "descendant" });
  }
  const selfCx = n.x + CARD_W / 2;
  const drops = new Map<string, number>();
  let i = 0;
  for (const p of n.partners) {
    if (!p.partnerId) {
      drops.set(p.familyId, selfCx);
      continue;
    }
    const px = n.x + (i + 1) * (CARD_W + SG);
    nodes.push({ key: `s-${p.partnerId}-${n.personId}`, kind: "person", personId: p.partnerId, x: px, y, role: "spouse" });
    const leftEdge = i === 0 ? n.x + CARD_W : px - SG;
    edges.push({ key: `cs-${p.familyId}`, kind: p.divorced ? "divorced" : "couple", d: `M ${leftEdge} ${y + CARD_H / 2} L ${px} ${y + CARD_H / 2}` });
    drops.set(p.familyId, i === 0 ? n.x + CARD_W + SG / 2 : px + CARD_W / 2);
    i++;
  }

  for (const gr of n.groups) {
    const dropX = drops.get(gr.familyId) ?? selfCx;
    const startY = i > 0 && dropX !== selfCx && dropX === n.x + CARD_W + SG / 2 ? y + CARD_H / 2 : y + CARD_H;
    const joinY = y + CARD_H + VG / 2;
    const kidCenters = gr.kids.map((k) => k.x + CARD_W / 2);
    edges.push({ key: `dd-${gr.familyId}`, kind: "parent", d: `M ${dropX} ${startY} L ${dropX} ${joinY}` });
    const minX = Math.min(dropX, ...kidCenters);
    const maxX = Math.max(dropX, ...kidCenters);
    edges.push({ key: `db-${gr.familyId}`, kind: "parent", d: `M ${minX} ${joinY} L ${maxX} ${joinY}` });
    for (const cx of kidCenters) {
      edges.push({ key: `dk-${gr.familyId}-${cx}`, kind: "parent", d: `M ${cx} ${joinY} L ${cx} ${joinY + VG / 2}` });
    }
    for (const k of gr.kids) emitDesc(g, k, nodes, edges, { placeholders: opts.placeholders });
  }

  if (opts.placeholders && n.gen === 0) {
    // "+ Ajouter un enfant" / "+ Ajouter un conjoint" next to the focus.
    const lastRight = n.x + n.unitWidth;
    if (n.partners.filter((p) => p.partnerId).length === 0) {
      nodes.push({ key: `ph-spouse-${n.personId}`, kind: "placeholder", relation: "spouse", anchorId: n.personId, x: lastRight + SG, y });
      edges.push({ key: `phs-${n.personId}`, kind: "couple", d: `M ${lastRight} ${y + CARD_H / 2} L ${lastRight + SG} ${y + CARD_H / 2}` });
    }
    if (n.groups.length === 0) {
      const cy = y + ROW;
      const cx = n.partners.some((p) => p.partnerId) ? n.x + CARD_W + SG / 2 : selfCx;
      nodes.push({ key: `ph-child-${n.personId}`, kind: "placeholder", relation: "child", anchorId: n.personId, x: cx - CARD_W / 2, y: cy });
      edges.push({ key: `phc-${n.personId}`, kind: "parent", d: `M ${cx} ${y + CARD_H} L ${cx} ${cy}` });
    }
  }
}

// ---------------------------------------------------------------------------
// Public layouts
// ---------------------------------------------------------------------------

function finish(nodes: LNode[], edges: LEdge[], focus: { x: number; y: number }): Layout {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const n of nodes) {
    minX = Math.min(minX, n.x);
    minY = Math.min(minY, n.y);
    maxX = Math.max(maxX, n.x + CARD_W);
    maxY = Math.max(maxY, n.y + CARD_H);
  }
  if (!nodes.length) minX = minY = maxX = maxY = 0;
  return { nodes, edges, bounds: { minX, minY, maxX, maxY }, focus };
}

export type ViewMode = "family" | "ancestors" | "descendants";

export function computeLayout(
  g: Graph,
  focusId: string,
  mode: ViewMode,
  opts: { up: number; down: number; placeholders?: boolean; siblings?: boolean },
): Layout {
  const nodes: LNode[] = [];
  const edges: LEdge[] = [];
  const placeholders = opts.placeholders ?? true;
  if (!g.get(focusId)) return finish(nodes, edges, { x: 0, y: 0 });

  if (mode === "ancestors") {
    const anc = buildAnc(g, focusId, opts.up, 0, placeholders, new Set());
    placeAnc(anc, 0);
    emitAnc(g, anc, nodes, edges, false);
    return finish(nodes, edges, { x: anc.cx, y: CARD_H / 2 });
  }

  const desc = buildDesc(g, focusId, mode === "descendants" ? opts.down : opts.down, 0, new Set());
  placeDesc(desc, 0);
  const focusCx = desc.x + CARD_W / 2;

  if (mode === "descendants") {
    emitDesc(g, desc, nodes, edges, { placeholders });
    return finish(nodes, edges, { x: focusCx, y: CARD_H / 2 });
  }

  // Family view (hourglass): ancestors above, descendants below, siblings
  // on the focus row to the left.
  emitDesc(g, desc, nodes, edges, { placeholders });
  const anc = buildAnc(g, focusId, opts.up, 0, placeholders, new Set());
  placeAnc(anc, 0);
  shiftAnc(anc, focusCx - anc.cx);

  const sibs = opts.siblings === false ? [] : g.siblings(focusId);
  const sibCenters: number[] = [];
  if (sibs.length && (anc.father || anc.mother)) {
    // Keep the siblings clear of the descendants block's left edge on row 0.
    let x = desc.x - HG - CARD_W;
    for (const s of [...sibs].reverse()) {
      nodes.push({ key: `sib-${s}`, kind: "person", personId: s, x, y: 0, role: "sibling" });
      sibCenters.push(x + CARD_W / 2);
      x -= CARD_W + HG;
    }
  }
  emitAnc(g, anc, nodes, edges, true, sibCenters);
  return finish(nodes, edges, { x: focusCx, y: CARD_H / 2 });
}
