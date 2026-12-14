"use client";

import { useMemo } from "react";
import type { Graph, GPerson } from "@/lib/tree-layout";

const SPAN = 240; // degrees covered by the fan
const START = -90 - SPAN / 2;
const R0 = 78; // center disc radius

function ringWidth(g: number) {
  return g <= 3 ? 82 : g <= 5 ? 72 : 112;
}
function radius(g: number) {
  let r = R0;
  for (let i = 1; i <= g; i++) r += ringWidth(i);
  return r;
}

const rad = (deg: number) => (deg * Math.PI) / 180;
const pt = (r: number, deg: number): [number, number] => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];

function sector(r1: number, r2: number, a1: number, a2: number) {
  const [x1, y1] = pt(r2, a1);
  const [x2, y2] = pt(r2, a2);
  const [x3, y3] = pt(r1, a2);
  const [x4, y4] = pt(r1, a1);
  const large = a2 - a1 > 180 ? 1 : 0;
  return `M ${x1} ${y1} A ${r2} ${r2} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${r1} ${r1} 0 ${large} 0 ${x4} ${y4} Z`;
}

/** Fan chart (« roue d'ascendance ») of `focusId`, up to `generations` rings. */
export function FanChart({
  graph,
  focusId,
  generations,
  selectedId,
  onSelect,
  onFocus,
}: {
  graph: Graph;
  focusId: string;
  generations: number;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
}) {
  // Ahnentafel layers: layer g has 2^g slots, father at 2i, mother at 2i+1.
  const layers = useMemo(() => {
    const out: Array<Array<string | null>> = [[focusId]];
    for (let g = 1; g <= generations; g++) {
      const prev = out[g - 1];
      const cur: Array<string | null> = [];
      for (const id of prev) {
        const p = id ? graph.parents(id) : { father: null, mother: null };
        cur.push(p.father, p.mother);
      }
      out.push(cur);
    }
    return out;
  }, [graph, focusId, generations]);

  const R = radius(generations);
  const focus = graph.get(focusId);

  return (
    <svg
      viewBox={`${-R - 10} ${-R - 10} ${2 * R + 20} ${R + 10 + R * 0.55}`}
      width={2 * R + 20}
      height={R + 10 + R * 0.55}
      className="select-none overflow-visible"
    >
      {layers.slice(1).map((layer, gi) => {
        const g = gi + 1;
        const r1 = radius(g - 1);
        const r2 = radius(g);
        const step = SPAN / layer.length;
        return layer.map((id, i) => {
          const a1 = START + i * step;
          const a2 = a1 + step;
          const p = graph.get(id);
          const isFather = i % 2 === 0;
          return (
            <g key={`${g}-${i}`}>
              <path
                d={sector(r1, r2, a1, a2)}
                onClick={() => p && onSelect(p.id)}
                onDoubleClick={() => p && onFocus(p.id)}
                className={
                  p
                    ? `cursor-pointer stroke-background transition-[filter] hover:brightness-95 ${
                        selectedId === p.id ? "fill-primary/25" : isFather ? "fill-male/12" : "fill-female/12"
                      }`
                    : "fill-muted/60 stroke-background"
                }
                strokeWidth={2}
              />
              {p && <SegmentLabel p={p} g={g} r1={r1} r2={r2} a1={a1} a2={a2} />}
            </g>
          );
        });
      })}
      <g className="cursor-pointer" onClick={() => focus && onSelect(focus.id)}>
        <circle r={R0 - 2} className="fill-primary" />
        {focus && (
          <text textAnchor="middle" className="fill-primary-foreground" style={{ fontSize: 13, fontWeight: 600 }}>
            <tspan x={0} dy={-6}>{truncate(focus.g ?? "", 14)}</tspan>
            <tspan x={0} dy={16} style={{ textTransform: "uppercase", fontSize: 11 }}>{truncate(focus.s ?? "", 14)}</tspan>
            <tspan x={0} dy={16} style={{ fontSize: 10, opacity: 0.8 }}>
              {focus.b ?? "?"}
              {focus.l ? "" : ` – ${focus.d ?? "?"}`}
            </tspan>
          </text>
        )}
      </g>
    </svg>
  );
}

function truncate(s: string, n: number) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function SegmentLabel({ p, g, r1, r2, a1, a2 }: { p: GPerson; g: number; r1: number; r2: number; a1: number; a2: number }) {
  const mid = (a1 + a2) / 2;
  const rm = (r1 + r2) / 2;
  const [x, y] = pt(rm, mid);
  const years = `${p.b ?? "?"}${p.l ? "" : `–${p.d ?? "?"}`}`;
  const given = (p.g ?? "").split(" ")[0];

  if (g <= 3) {
    // Wide segments: text follows the arc tangent.
    let rot = mid + 90;
    if (rot > 90 && rot < 270) rot -= 180;
    const arcLen = (rad(a2 - a1) * rm) / 7.2;
    return (
      <text transform={`translate(${x} ${y}) rotate(${rot})`} textAnchor="middle" className="pointer-events-none fill-foreground">
        <tspan x={0} dy={-8} style={{ fontSize: 12, fontWeight: 600 }}>{truncate(given, arcLen)}</tspan>
        <tspan x={0} dy={14} style={{ fontSize: 10.5, textTransform: "uppercase", fontWeight: 500 }}>{truncate(p.s ?? "", arcLen)}</tspan>
        <tspan x={0} dy={13} style={{ fontSize: 9.5 }} className="fill-muted-foreground">{years}</tspan>
      </text>
    );
  }
  // Narrow segments: text runs along the radius.
  let rot = mid;
  if (mid < -90) rot = mid + 180;
  const room = (r2 - r1) / 6.2;
  const size = g >= 6 ? 8.5 : 9.5;
  return (
    <text transform={`translate(${x} ${y}) rotate(${rot})`} textAnchor="middle" className="pointer-events-none fill-foreground">
      <tspan x={0} dy={g >= 6 ? -1 : -4} style={{ fontSize: size, fontWeight: 600 }}>
        {truncate(`${given} ${(p.s ?? "").toUpperCase()}`, room)}
      </tspan>
      {g < 7 && (
        <tspan x={0} dy={size + 2} style={{ fontSize: size - 1 }} className="fill-muted-foreground">
          {years}
        </tspan>
      )}
    </text>
  );
}
