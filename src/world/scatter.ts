/**
 * Ground cover and grass, scattered per tile from the tile's coordinates (like trees and flowers),
 * so it appears and vanishes with the tiles and never needs storing. Pure TypeScript, tested.
 * Ground cover is decoration only: nothing here blocks the player or the guides.
 */
import { createRng } from "../audio/rng";

export type CoverKind = "fern" | "rock" | "log" | "stump" | "bush" | "mushroom";

export interface Cover {
  x: number;
  z: number;
  kind: CoverKind;
  scale: number;
  /** Heading in radians (logs lie along it). */
  rot: number;
  /** Stable 0–1 value used to thin cover out at the forest edge, like trees. */
  r: number;
  /** 0–1: a little colour variation. */
  shade: number;
}

export interface CoverCounts {
  ferns: number;
  rocks: number;
  logs: number;
  /** Broken stumps (optional so older callers still work). */
  stumps?: number;
  /** Explore: low clumps of leaves, and small clusters of mushrooms. */
  bushes?: number;
  mushrooms?: number;
}

function hash(cx: number, cz: number, seed: number): number {
  let h = (Math.imul(cx, 374761393) + Math.imul(cz, 668265263) + Math.imul(seed, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function coverForTile(cx: number, cz: number, counts: CoverCounts, tileSize: number, clearingRadius: number, seed = 11): Cover[] {
  const rng = createRng(hash(cx, cz, seed));
  const out: Cover[] = [];
  const add = (kind: CoverKind, n: number, lo: number, hi: number) => {
    for (let i = 0; i < n; i++) {
      const x = (cx + rng()) * tileSize;
      const z = (cz + rng()) * tileSize;
      const scale = lo + rng() * (hi - lo);
      const rot = rng() * Math.PI * 2;
      const r = rng();
      const shade = rng();
      if (Math.hypot(x, z) < clearingRadius) continue;
      out.push({ x, z, kind, scale, rot, r, shade });
    }
  };
  add("fern", counts.ferns, 0.7, 1.4);
  add("rock", counts.rocks, 0.6, 1.5);
  add("log", counts.logs, 0.8, 1.6);
  add("stump", counts.stumps ?? 0, 0.8, 1.4);
  // Added after the others, so the kinds above stay exactly where they were.
  add("bush", counts.bushes ?? 0, 0.7, 1.5);
  add("mushroom", counts.mushrooms ?? 0, 0.7, 1.3);
  return out;
}

export interface Tuft {
  x: number;
  z: number;
  scale: number;
  rot: number;
  /** 0–1 index into the green palette. */
  shade: number;
}

/** Grass tufts for a tile (used in the meadow). */
export function grassForTile(cx: number, cz: number, count: number, tileSize: number, seed = 23): Tuft[] {
  const rng = createRng(hash(cx, cz, seed));
  const out: Tuft[] = [];
  for (let i = 0; i < count; i++) {
    out.push({ x: (cx + rng()) * tileSize, z: (cz + rng()) * tileSize, scale: 0.6 + rng() * 0.9, rot: rng() * Math.PI * 2, shade: rng() });
  }
  return out;
}

export type Species = "spruce" | "fir" | "pine" | "birch" | "snag" | "oak" | "beech";
export const SPECIES: readonly Species[] = ["spruce", "fir", "pine", "birch", "snag", "oak", "beech"];

/**
 * A tree's species from where it stands (a separate hash, so forests keep their trees where they were):
 * `shares` says how common each is, and need not add up to 1. The far tree line only ever uses conifers.
 */
export function speciesAt(x: number, z: number, shares: Partial<Record<Species, number>>, conifersOnly = false): Species {
  const h = hash(Math.floor(x * 8), Math.floor(z * 8), 99) / 4294967296;
  const order: readonly Species[] = conifersOnly ? ["spruce", "fir"] : SPECIES;
  const total = order.reduce((t, k) => t + (shares[k] ?? 0), 0);
  let at = h * total;
  for (const k of order) {
    at -= shares[k] ?? 0;
    if (at < 0) return k;
  }
  return order[order.length - 1];
}

/** Lean (radians) and extra height scale for a tree, from where it stands, so no two stand quite alike. */
export function treeLook(x: number, z: number, maxLeanDegrees: number, heightVariation: number): { leanX: number; leanZ: number; height: number } {
  const a = hash(Math.floor(x * 8), Math.floor(z * 8), 5) / 4294967296;
  const b = hash(Math.floor(x * 8), Math.floor(z * 8), 6) / 4294967296;
  const c = hash(Math.floor(x * 8), Math.floor(z * 8), 7) / 4294967296;
  const max = (maxLeanDegrees * Math.PI) / 180;
  return { leanX: (a * 2 - 1) * max, leanZ: (b * 2 - 1) * max, height: 1 + (c * 2 - 1) * heightVariation };
}
