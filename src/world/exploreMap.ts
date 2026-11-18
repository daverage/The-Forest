/**
 * Explore's map, made once when the forest loads (pure, tested; GDD: Explore). From one seed it lays out the whole place before the
 * player takes a step, so the meadow is always at a real, fixed distance:
 *  - the forest's edge: a ring round the start whose radius rises and falls smoothly with the direction (never a perfect circle),
 *    about five minutes' straight walk away;
 *  - footpaths: a few winding paths from the clearing at the start out through the forest into the meadow, so there is always a way
 *    to follow, and a player who wanders can find one and know it leads out;
 *  - glades: open clearings along the paths and here and there in the forest, where grass and flowers grow and animals graze.
 * Nothing grows on a path or in a glade. Everything else (trees, undergrowth) is still made tile by tile from the same seed.
 */
import type { Tuning } from "../state/StateModel";
import { createRng } from "../audio/rng";
import { keepFraction } from "./edge";
import { generateStream, streamDistance, type Stream } from "./stream";

export interface Point {
  x: number;
  z: number;
}

export interface Glade extends Point {
  r: number;
}

export interface ExploreMap {
  seed: number;
  /** The forest's radius sampled round the start (index i is the bearing i / n of a turn; Babylon bearings, direction = (sin, cos)). */
  edge: number[];
  paths: Point[][];
  glades: Glade[];
  /** The brook, from its spring to the meadow (world/stream.ts); null if no place for its spring was found. */
  stream: Stream | null;
}

const TAU = Math.PI * 2;

export function generateExploreMap(seed: number, tuning: Tuning): ExploreMap {
  const m = tuning.explore.map;
  const rng = createRng(seed);
  // The edge: a few slow waves round the ring, scaled so the whole stays within base ± amplitude.
  const waves = [2, 3, 5, 7].map((k, i) => ({ k, a: rng() * (1 / (i + 1)), p: rng() * TAU }));
  const sumA = waves.reduce((s, w) => s + w.a, 0) || 1;
  const edge: number[] = [];
  for (let i = 0; i < m.edgeSamples; i++) {
    const t = (i / m.edgeSamples) * TAU;
    const v = waves.reduce((s, w) => s + w.a * Math.sin(w.k * t + w.p), 0) / sumA;
    edge.push(tuning.explore.forestRadius + m.edgeAmplitude * v);
  }
  const map: ExploreMap = { seed, edge, paths: [], glades: [{ x: 0, z: 0, r: m.startGladeRadius }], stream: null };
  // Paths: spread round the start, each wandering smoothly but always heading outwards, until it is well into the meadow.
  const turn = rng() * TAU;
  for (let i = 0; i < m.paths; i++) {
    const bearing0 = turn + ((i + (rng() - 0.5) * 0.6) / m.paths) * TAU;
    const p1 = rng() * TAU;
    const p2 = rng() * TAU;
    const pts: Point[] = [{ x: 0, z: 0 }];
    let x = 0;
    let z = 0;
    for (let s = m.pathStep; s < 4 * tuning.explore.forestRadius; s += m.pathStep) {
      const radial = s < 20 ? bearing0 : Math.atan2(x, z);
      const h = radial + m.pathWander * (Math.sin(s / 41 + p1) + 0.6 * Math.sin(s / 17 + p2));
      x += Math.sin(h) * m.pathStep;
      z += Math.cos(h) * m.pathStep;
      pts.push({ x, z });
      if (Math.hypot(x, z) > edgeRadius(map, x, z) + m.pathIntoMeadow) break;
    }
    map.paths.push(pts);
    // A glade somewhere along each path.
    const at = pts[Math.floor(pts.length * (0.3 + 0.45 * rng()))];
    map.glades.push({ x: at.x, z: at.z, r: m.gladeRadius[0] + rng() * (m.gladeRadius[1] - m.gladeRadius[0]) });
  }
  // And a few more out in the trees, away from the paths and each other.
  for (let tries = 0; map.glades.length < m.paths + 1 + m.extraGlades && tries < 200; tries++) {
    const a = rng() * TAU;
    const r = 60 + rng() * (tuning.explore.forestRadius - m.edgeAmplitude - 120);
    const g = { x: Math.sin(a) * r, z: Math.cos(a) * r, r: m.gladeRadius[0] + rng() * (m.gladeRadius[1] - m.gladeRadius[0]) };
    if (map.glades.some((o) => Math.hypot(o.x - g.x, o.z - g.z) < o.r + g.r + 40)) continue;
    if (pathDistance(map, g.x, g.z) < g.r + 15) continue;
    map.glades.push(g);
  }
  map.stream = generateStream(map, tuning);
  return map;
}

/** The forest's radius in the direction of (x, z) from the start, smoothly between samples. */
export function edgeRadius(map: ExploreMap, x: number, z: number): number {
  const n = map.edge.length;
  const t = (((Math.atan2(x, z) / TAU) % 1) + 1) % 1 * n;
  const i = Math.floor(t) % n;
  const f = t - Math.floor(t);
  return map.edge[i] * (1 - f) + map.edge[(i + 1) % n] * f;
}

/** Like `along` for the journey's way out: `edge.fieldStart` exactly at the forest's edge, less inside, more out in the meadow. */
export function mapOut(map: ExploreMap, x: number, z: number, tuning: Tuning): number {
  return Math.hypot(x, z) - edgeRadius(map, x, z) + tuning.edge.fieldStart;
}

/** Segments of every path by grid cell (built once per map, on first use), so a distance check looks only at segments nearby. */
const CELL = 32;
const segmentGrids = new WeakMap<ExploreMap, Map<string, Array<[Point, Point]>>>();
function segmentGrid(map: ExploreMap): Map<string, Array<[Point, Point]>> {
  let grid = segmentGrids.get(map);
  if (grid) return grid;
  grid = new Map();
  for (const path of map.paths) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1];
      const b = path[i];
      const keys = new Set([`${Math.floor(a.x / CELL)},${Math.floor(a.z / CELL)}`, `${Math.floor(b.x / CELL)},${Math.floor(b.z / CELL)}`]);
      for (const k of keys) (grid.get(k) ?? grid.set(k, []).get(k)!).push([a, b]);
    }
  }
  segmentGrids.set(map, grid);
  return grid;
}

/** Distance from (x, z) to the nearest path's centre line: exact up to 32 m; further than that it may say Infinity. */
export function pathDistance(map: ExploreMap, x: number, z: number): number {
  const grid = segmentGrid(map);
  const cx = Math.floor(x / CELL);
  const cz = Math.floor(z / CELL);
  let best = Infinity;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      for (const [a, b] of grid.get(`${cx + i},${cz + j}`) ?? []) {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len2 = dx * dx + dz * dz || 1e-9;
        const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
        best = Math.min(best, Math.hypot(a.x + dx * k - x, a.z + dz * k - z));
      }
    }
  return best;
}

/** The glade (x, z) is in, if any. */
export function gladeAt(map: ExploreMap, x: number, z: number, margin = 0): Glade | null {
  return map.glades.find((g) => Math.hypot(g.x - x, g.z - z) < g.r + margin) ?? null;
}

/** May a tree (or a bush, log or rock) stand here? Not on a path, not in a glade, and thinning out into the meadow. */
export function treeAllowed(map: ExploreMap, item: { x: number; z: number; r: number }, tuning: Tuning, extra = 0): boolean {
  if (item.r >= keepFraction(mapOut(map, item.x, item.z, tuning), tuning)) return false;
  if (gladeAt(map, item.x, item.z, extra)) return false;
  if (map.stream && streamDistance(map.stream, item.x, item.z, tuning) < tuning.explore.stream.clearance + extra) return false;
  return pathDistance(map, item.x, item.z) > tuning.explore.map.pathHalfWidth + tuning.explore.map.pathTreeClearance + extra;
}

/**
 * The forest's edge as seen from the meadow: rows of far, non-colliding trees just inside the edge, along the part of the ring near
 * the player and beyond the real trees round them (so the two never double up). The same place always gives the same trees.
 */
export function mapTreeLine(map: ExploreMap, px: number, pz: number, tuning: Tuning): Array<{ x: number; z: number; scale: number; r: number }> {
  const t = tuning.explore.treeLine;
  const R = edgeRadius(map, px, pz);
  if (Math.hypot(px, pz) < R - t.reach) return [];
  const out: Array<{ x: number; z: number; scale: number; r: number }> = [];
  const a0 = Math.atan2(px, pz);
  t.rows.forEach((inset, row) => {
    const n = Math.floor((TAU * R) / t.spacing);
    const span = Math.ceil((t.reach / R / TAU) * n) + 1;
    const centre = Math.round((a0 / TAU) * n);
    for (let j = centre - span; j <= centre + span; j++) {
      const i = ((j % n) + n) % n;
      const h = Math.abs(Math.sin(i * 12.9898 + row * 78.233) * 43758.5453) % 1;
      const a = ((i + 0.8 * (h - 0.5)) / n) * TAU;
      const rr = edgeRadius(map, Math.sin(a), Math.cos(a)) - inset + (h - 0.5) * t.spacing;
      const x = Math.sin(a) * rr;
      const z = Math.cos(a) * rr;
      const d = Math.hypot(x - px, z - pz);
      if (d < t.minDistance || d > t.reach) continue;
      if (pathDistance(map, x, z) < tuning.explore.map.pathHalfWidth + 2) continue; // the paths stay open to the meadow
      out.push({ x, z, scale: 1 + 0.6 * h, r: 0 });
    }
  });
  return out;
}

/** A new forest for each visit: a seed from 2 upwards (never the journey's own seed, 1). */
export function exploreSeed(random: () => number): number {
  return 2 + Math.floor(random() * 2147483000);
}
