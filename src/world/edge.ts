/**
 * The way out (GDD: phases 5 and 6). When the exit unlocks, an origin and a
 * heading are fixed. Measured along that heading, the trees thin out and give
 * way to a sunlit meadow, so the forest edge appears ahead along the guides'
 * path. Pure maths, no Babylon.
 */
import type { Tuning } from "../state/StateModel";
import type { Tree } from "./tiles";

export interface EdgeLine {
  ox: number;
  oz: number;
  /** Heading in radians; direction = (sin, cos). */
  heading: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Signed distance along the edge heading from the origin. */
export function along(edge: EdgeLine, x: number, z: number): number {
  return (x - edge.ox) * Math.sin(edge.heading) + (z - edge.oz) * Math.cos(edge.heading);
}

/** Fraction of trees kept at this distance: 1 in the forest, 0 in the meadow. */
export function keepFraction(distance: number, tuning: Tuning): number {
  const e = tuning.edge;
  return 1 - clamp01((distance - e.thinStart) / (e.thinEnd - e.thinStart));
}

export function thinTrees(trees: readonly Tree[], edge: EdgeLine | null, tuning: Tuning): Tree[] {
  if (!edge) return trees.slice();
  return trees.filter((t) => t.r < keepFraction(along(edge, t.x, t.z), tuning));
}

/** 0 in the forest, 1 in the meadow: drives sky, ground and light. */
export function fieldMix(distance: number, tuning: Tuning): number {
  const e = tuning.edge;
  return clamp01((distance - e.thinStart * 2) / (e.fieldStart - e.thinStart * 2));
}

export function inField(distance: number, tuning: Tuning): boolean {
  return distance >= tuning.edge.fieldStart;
}

/**
 * A far tree line for the meadow: a ring of tall silhouettes round the meadow's centre, only on the far
 * side of the way out, so the sunlit field has a dark horizon of trees (GDD: The field). They never
 * collide. Deterministic: the same edge gives the same ring.
 */
export function horizonTrees(edge: EdgeLine, tuning: Tuning): Tree[] {
  const sc = tuning.scenery;
  const e = tuning.edge;
  const dx = Math.sin(edge.heading);
  const dz = Math.cos(edge.heading);
  const cx = edge.ox + dx * (e.fieldStart + sc.horizonRadius * 0.5);
  const cz = edge.oz + dz * (e.fieldStart + sc.horizonRadius * 0.5);
  const out: Tree[] = [];
  for (let i = 0; i < sc.horizonTrees; i++) {
    // Evenly spread round the ring with a stable wobble, so it looks like a tree line and not a fence.
    const a = (i / sc.horizonTrees) * Math.PI * 2 + 0.37 * Math.sin(i * 12.9898);
    const jitter = (Math.abs(Math.sin(i * 78.233) * 43758.5453) % 1) * 2 - 1;
    const radius = sc.horizonRadius + jitter * sc.horizonRadiusJitter;
    const x = cx + Math.sin(a) * radius;
    const z = cz + Math.cos(a) * radius;
    if (along(edge, x, z) < e.fieldStart + sc.horizonMinAlong) continue; // the forest side already has trees
    out.push({ x, z, scale: 1.1 + 0.9 * ((Math.abs(Math.sin(i * 4.1414) * 9301.7) % 1)), r: 0 });
  }
  return out;
}
