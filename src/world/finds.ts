/**
 * Explore's things to find (pure, tested; GDD: Explore): old stones, a cairn, a ruined cottage, a carved totem, a well, a bench and
 * a shelter in the woods, each with a short text about one mental health problem (`findTexts.json`, a draft awaiting clinical and
 * lived-experience review). Where they stand, which object each text is on, and the small differences in their shapes all come from
 * the visit's seed, so every visit is different.
 *  - Placement: one in each glade away from the paths (found by wandering), the rest just beside a footpath (found by walking), never
 *    near the start, never close to one another, always inside the forest.
 *  - Shapes are described here as simple parts (boxes, tapered cylinders, rough stones) so the look and the collision come from one
 *    description: the scenery builds the parts, the solid ones become circles the player and the animals go round.
 *  - Reading: walk up to one and its words show; walk away and they fade. Nothing to press, nothing to collect, no score.
 */
import type { Tuning } from "../state/StateModel";
import { createRng } from "../audio/rng";
import { pathDistance, type ExploreMap, type Point } from "./exploreMap";
import { streamDistance } from "./stream";
import texts from "./findTexts.json";
import tuningJson from "../state/tuning.json";

export type FindKind = "stone" | "circle" | "cairn" | "ruin" | "totem" | "well" | "bench" | "shelter" | "statue" | "hut" | "shrine" | "camp" | "columns" | PropKind;
/** Things in the wood with no words: the stones round the brook's spring and its footbridges. Never placed as finds. */
export type PropKind = "spring" | "bridge";
export const FIND_KINDS: readonly FindKind[] = ["stone", "circle", "cairn", "ruin", "totem", "well", "bench", "shelter", "statue", "hut", "shrine", "camp", "columns"];

/** A premade model file (tuning `explore.finds.files`). */
export interface ModelFile {
  file: string;
  /** Width and depth over height, measured from the file (before `turn`). */
  aspect: number[];
  /** Turn (radians) so that its front faces −z (the path). */
  turn?: number;
  /** Open underneath (a roof on posts): only its corners are solid. */
  open?: boolean;
  /** Colours to use instead of the model's own, by material name (sRGB 0–1). */
  colors?: Record<string, number[]>;
}

export const MODEL_FILES = (({ $comment: _, ...files }) => files)(tuningJson.explore.finds.files) as Record<string, ModelFile>;

/**
 * One premade model placed in a find's frame. It is scaled to `height`; `width` and `depth` (metres, after its turn) stretch it
 * if given, otherwise it keeps its own proportions. `tilt` leans it (x, z radians; a stone lying down).
 */
export interface Piece {
  key: string;
  x: number;
  z: number;
  y?: number;
  rot?: number;
  height: number;
  width?: number;
  depth?: number;
  tilt?: [number, number];
  /** Not solid (lying low, or a fallen stone the player can step round). */
  passable?: boolean;
  /** A doorway this wide (metres) in the middle of its front (−z) wall, left open so the player can walk in. */
  door?: number;
}

/** A model's size in its find's frame, after its own turn. */
export function pieceSize(p: Piece): { w: number; d: number } {
  const f = MODEL_FILES[p.key];
  const turned = Math.abs(Math.sin(f.turn ?? 0)) > 0.7;
  const w = p.width ?? p.height * f.aspect[turned ? 1 : 0];
  const d = p.depth ?? p.height * f.aspect[turned ? 0 : 1];
  return { w, d };
}

/** Circles round a model's footprint (w × d): a row along the middle of a slim one, the outline of a big one, the corners of an open one. */
export function footprintSolids(w: number, d: number, open: boolean, door = 0): Solid[] {
  if (open) return [-1, 1].flatMap((sx) => [-1, 1].map((sz) => ({ x: (sx * w) / 2 * 0.85, z: (sz * d) / 2 * 0.85, r: 0.22 })));
  const small = Math.min(w, d);
  if (small < 2.2) {
    const r = small / 2;
    const long = Math.max(w, d);
    const n = Math.max(1, Math.ceil((long - small) / r) + 1);
    return Array.from({ length: n }, (_, i) => {
      const t = n === 1 ? 0 : (i / (n - 1) - 0.5) * (long - small);
      return w >= d ? { x: t, z: 0, r } : { x: 0, z: t, r };
    });
  }
  const out: Solid[] = [];
  const r = 0.4;
  const step = 0.7;
  for (const sz of [-1, 1])
    for (let x = -w / 2 + r; x <= w / 2 - r + 1e-6; x += step) {
      if (sz < 0 && Math.abs(x) < door / 2 + r) continue; // the doorway
      out.push({ x, z: (sz * d) / 2 - sz * r, r });
    }
  for (const sx of [-1, 1]) for (let z = -d / 2 + r + step; z <= d / 2 - r - step + 1e-6; z += step) out.push({ x: (sx * w) / 2 - sx * r, z, r });
  return out;
}

export interface FindText {
  id: string;
  title: string;
  body: string[];
}

export interface Find extends Point {
  kind: FindKind;
  /** Which way it faces (Babylon yaw). */
  rot: number;
  text: FindText;
  /** Where on it the words are ("Carved into the standing stone"). */
  where: string;
  /** Its own seed, for the small differences in its shape. */
  seed: number;
  /** Nothing else grows within this radius. */
  clear: number;
}

/** One piece of a find, in its own frame (y up, metres; position is the piece's centre). */
export interface Part {
  shape: "box" | "cyl" | "rock";
  /** box: width, height, depth. cyl: bottom diameter, height, top diameter. rock: the three radii. */
  size: [number, number, number];
  pos: [number, number, number];
  /** Rotation (x, y, z) in radians. */
  rot?: [number, number, number];
  color: [number, number, number];
  /** cyl only: sides (5 or 6 look hewn). */
  sides?: number;
}

export interface Solid {
  x: number;
  z: number;
  r: number;
}

const TAU = Math.PI * 2;
const STONE: [number, number, number] = [0.56, 0.56, 0.52];
const MOSS: [number, number, number] = [0.36, 0.42, 0.25];
const WOOD: [number, number, number] = [0.42, 0.31, 0.2];
const OLD_WOOD: [number, number, number] = [0.36, 0.3, 0.24];

const shade = (c: readonly number[], k: number): [number, number, number] => [c[0] * k, c[1] * k, c[2] * k];

/** The parts of one find, and its solid footprint, in its own frame. */
export function findShape(kind: FindKind, seed: number): { parts: Part[]; solids: Solid[]; pieces: Piece[] | null; extra: Part[] } {
  const built = builtShape(kind, seed);
  const assembly = findPieces(kind, seed);
  if (!assembly) return { ...built, pieces: null, extra: [] };
  // Premade models: they are what is drawn (the built parts only if a file fails to load), so their footprints are what is solid.
  const solids: Solid[] = [];
  for (const p of assembly.pieces) {
    if (p.passable) continue;
    const { w, d } = pieceSize(p);
    const c = Math.cos(p.rot ?? 0);
    const sn = Math.sin(p.rot ?? 0);
    for (const q of footprintSolids(w, d, !!MODEL_FILES[p.key].open, p.door)) solids.push({ x: p.x + q.x * c + q.z * sn, z: p.z - q.x * sn + q.z * c, r: q.r });
  }
  for (const e of assembly.extra) if (e.shape === "box") solids.push(...footprintSolids(e.size[0], e.size[2], false).map((q) => ({ x: q.x + e.pos[0], z: q.z + e.pos[2], r: q.r })));
  return { parts: built.parts, solids, pieces: assembly.pieces, extra: assembly.extra };
}

/**
 * Which premade models make up a find, and where (null: the kind is built, a totem or a bench). `extra` are built parts drawn with
 * them (a statue's plinth). The stone circle is made of the standing stones, the ruin of wall sections, the cairn of stacked stones.
 */
export function findPieces(kind: FindKind, seed: number): { pieces: Piece[]; extra: Part[] } | null {
  const rng = createRng(seed + 101);
  const j = (v: number, by: number) => v * (1 + (rng() * 2 - 1) * by);
  const stoneKey = () => (rng() < 0.5 ? "stone-1" : "stone-4");
  const pieces: Piece[] = [];
  const extra: Part[] = [];
  switch (kind) {
    case "stone":
      pieces.push({ key: seed % 2 ? "stone-4" : "stone-1", x: 0, z: 0, height: j(2.65, 0.06), rot: rng() * 0.6 - 0.3 });
      break;
    case "circle": {
      const n = 7;
      const R = j(3.6, 0.1);
      const fallen = 1 + Math.floor(rng() * (n - 1));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng() * 0.15;
        const key = stoneKey();
        const h = i === 0 ? 2.4 : j(1.6, 0.18);
        if (i === fallen) pieces.push({ key, x: Math.sin(a) * R, z: Math.cos(a) * R, y: 0.25, height: h, rot: a + 1.2, tilt: [1.5, 0], passable: true });
        else pieces.push({ key, x: Math.sin(a) * R, z: Math.cos(a) * R, height: h, rot: a + rng() * 0.8 });
      }
      break;
    }
    case "cairn": {
      let y = 0;
      let w = j(1.5, 0.08);
      for (let i = 0; i < 7; i++) {
        const key = ["rock-b", "rock-a", "rock-d"][i % 3];
        const aspect = MODEL_FILES[key].aspect[0];
        const h = w / aspect;
        pieces.push({ key, x: (rng() - 0.5) * 0.1 * w, z: (rng() - 0.5) * 0.1 * w, y, height: h, rot: rng() * TAU, passable: i > 0 });
        y += h * 0.82;
        w *= 0.8;
      }
      break;
    }
    case "ruin": {
      // A ruined cottage of wall sections, the doorway in the front (−z); sections broken down to different heights, one missing.
      const W = 6;
      const D = 4.6;
      const t = 0.29 * 1.2;
      const side = (x0: number, z0: number, x1: number, z1: number, n: number, door: number) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const rot = Math.atan2(x1 - x0, z1 - z0) - Math.PI / 2; // the wall's length lies along its own x
        for (let i = 0; i < n; i++) {
          if (i === door) continue;
          const f = (i + 0.5) / n;
          const h = Math.max(0.6, j(1.9, 0.12) * (rng() < 0.35 ? 0.45 : 1));
          pieces.push({ key: "wall", x: x0 + (x1 - x0) * f, z: z0 + (z1 - z0) * f, height: h, width: (len / n) * 1.02, depth: t, rot });
        }
      };
      side(-W / 2, D / 2, W / 2, D / 2, 3, -1); // back
      side(-W / 2, -D / 2, -W / 2, D / 2, 2, -1); // left
      side(W / 2, -D / 2, W / 2, D / 2, 2, -1); // right
      side(-W / 2, -D / 2, W / 2, -D / 2, 3, 1); // front, the doorway in the middle
      break;
    }
    case "well":
      pieces.push({ key: "well", x: 0, z: 0, height: 3.0 });
      break;
    case "shelter":
      pieces.push({ key: "shelter", x: 0, z: 0, height: 3.3 });
      break;
    case "statue":
      extra.push({ shape: "box", size: [1.5, 0.6, 1.1], pos: [0, 0.3, 0], color: [0.55, 0.54, 0.5] });
      pieces.push({ key: "statue", x: 0, z: 0, y: 0.6, height: 2.0, passable: true });
      break;
    case "hut":
      // The model's roof is steep and its stone foundation is the bottom tenth of it: at 9.6 m with 0.85 m sunk into the ground, a
      // 15 cm step is left and the door is about 1.85 m above it, an old cottage's door for a player of 1.73 m.
      pieces.push({ key: "house", x: 0, z: 0, y: -0.85, height: 9.6, door: 2.0 });
      break;
    case "shrine":
      pieces.push({ key: "shrine", x: 0, z: 0, height: 2.4 });
      break;
    case "bench":
      pieces.push({ key: "bench", x: 0, z: 0, height: 0.95 });
      break;
    case "spring": {
      // Mossy stones round the upstream side of the spring's pool (its front, −z, faces downstream).
      const R = tuningJson.explore.stream.poolRadius + tuningJson.explore.stream.bankWidth * 0.55;
      for (let i = 0; i < 7; i++) {
        const a = (-110 + (220 * i) / 6 + (rng() - 0.5) * 18) * (Math.PI / 180); // round the far side, about +z
        const h = 0.35 + rng() * (i % 3 === 1 ? 0.9 : 0.5);
        pieces.push({ key: ["rock-b", "rock-d", "rock-a"][i % 3], x: Math.sin(a) * R, z: Math.cos(a) * R, y: -0.12, height: h, rot: rng() * TAU });
      }
      break;
    }
    case "bridge":
      // A little footbridge, lying along the path. Its deck is walked over (not solid); its rails are (sliced from the model).
      pieces.push({ key: "bridge", x: 0, z: 0, height: tuningJson.explore.stream.bridgeHeight, width: tuningJson.explore.stream.bridgeLength, passable: true });
      break;
    case "camp": {
      // A camp someone has left for the day: a tent, a cold fire ring and a log to sit on.
      pieces.push({ key: "tent", x: 0.3, z: 1.6, height: 1.4, rot: rng() * 0.4 - 0.2 });
      pieces.push({ key: "fire-ring", x: 0, z: -1.1, height: 0.14, passable: true });
      pieces.push({ key: "fire-logs", x: 0, z: -1.1, height: 0.1, passable: true });
      pieces.push({ key: "log", x: -1.7, z: -0.9, height: 0.4, rot: 0.25 });
      break;
    }
    case "columns": {
      // An old folly: a ring of columns, some broken, round a stone block.
      const n = 6;
      const R = 2.8;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + 0.3;
        const broken = rng() < 0.45;
        pieces.push({ key: broken ? "column-broken" : "column", x: Math.sin(a) * R, z: Math.cos(a) * R, height: broken ? j(2.4, 0.2) : 3.4, rot: rng() * TAU });
      }
      pieces.push({ key: "block", x: 0, z: 0, height: 0.9, rot: rng() * 0.5 });
      break;
    }
    default:
      return null;
  }
  return { pieces, extra };
}

function builtShape(kind: FindKind, seed: number): { parts: Part[]; solids: Solid[] } {
  const rng = createRng(seed);
  const j = (v: number, by: number) => v * (1 + (rng() * 2 - 1) * by); // a little variation
  const parts: Part[] = [];
  const solids: Solid[] = [];
  const stoneColor = () => shade(STONE, 0.85 + rng() * 0.25);
  switch (kind) {
    case "stone": {
      const h = j(2.6, 0.12);
      parts.push({ shape: "cyl", size: [1.05, h, 0.62], pos: [0, h / 2 - 0.1, 0], rot: [j(0.04, 1), 0, j(0.05, 1)], color: stoneColor(), sides: 5 });
      parts.push({ shape: "cyl", size: [1.12, 0.35, 1.0], pos: [0, 0.12, 0], color: MOSS, sides: 5 }); // moss round its foot
      for (let i = 0; i < 3; i++) {
        const a = rng() * TAU;
        parts.push({ shape: "rock", size: [j(0.3, 0.3), j(0.2, 0.3), j(0.25, 0.3)], pos: [Math.sin(a) * 1.4, 0.08, Math.cos(a) * 1.4], color: stoneColor() });
      }
      solids.push({ x: 0, z: 0, r: 0.6 });
      break;
    }
    case "circle": {
      const n = 7;
      const R = j(3.6, 0.1);
      const fallen = Math.floor(rng() * n);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rng() * 0.15;
        const x = Math.sin(a) * R;
        const z = Math.cos(a) * R;
        const tallest = i === 0;
        const h = tallest ? 2.2 : j(1.4, 0.2);
        if (i === fallen && !tallest) {
          parts.push({ shape: "cyl", size: [0.8, h, 0.55], pos: [x, 0.3, z], rot: [Math.PI / 2, a + 0.6, 0], color: stoneColor(), sides: 5 });
        } else {
          parts.push({ shape: "cyl", size: [0.8, h, 0.55], pos: [x, h / 2 - 0.08, z], rot: [j(0.05, 1), a, j(0.05, 1)], color: stoneColor(), sides: 5 });
          solids.push({ x, z, r: 0.45 });
        }
      }
      break;
    }
    case "cairn": {
      let y = 0;
      let r = j(0.75, 0.1);
      for (let i = 0; i < 6; i++) {
        const ry = r * 0.55;
        parts.push({ shape: "rock", size: [r, ry, r * j(0.9, 0.1)], pos: [(rng() - 0.5) * 0.12, y + ry * 0.8, (rng() - 0.5) * 0.12], rot: [0, rng() * TAU, 0], color: stoneColor() });
        y += ry * 1.45;
        r *= 0.78;
      }
      solids.push({ x: 0, z: 0, r: 0.85 });
      break;
    }
    case "ruin": {
      // An old cottage: four broken walls with a doorway in the front (−z), so the player can walk in.
      const W = j(5.4, 0.08);
      const D = j(4.2, 0.08);
      const t = 0.45;
      const wall = (x0: number, z0: number, x1: number, z1: number, gapFrom = -1, gapTo = -1) => {
        const len = Math.hypot(x1 - x0, z1 - z0);
        const n = Math.max(2, Math.round(len / 0.9));
        const yaw = Math.atan2(x1 - x0, z1 - z0);
        for (let i = 0; i < n; i++) {
          const f0 = i / n;
          const f1 = (i + 1) / n;
          if (gapFrom >= 0 && f1 > gapFrom && f0 < gapTo) continue;
          const fm = (f0 + f1) / 2;
          const h = Math.max(0.35, 2.2 * (1 - 0.8 * Math.abs(Math.sin(fm * 5 + seed))) * j(1, 0.25));
          const x = x0 + (x1 - x0) * fm;
          const z = z0 + (z1 - z0) * fm;
          parts.push({ shape: "box", size: [t, h, (len / n) * 1.02], pos: [x, h / 2, z], rot: [0, yaw, 0], color: shade(STONE, 0.8 + rng() * 0.2) });
          for (let k = 0; k < 2; k++) solids.push({ x: x0 + (x1 - x0) * (f0 + (k + 0.5) / 2 / n), z: z0 + (z1 - z0) * (f0 + (k + 0.5) / 2 / n), r: 0.3 });
        }
      };
      wall(-W / 2, D / 2, W / 2, D / 2); // back
      wall(-W / 2, -D / 2, -W / 2, D / 2); // left
      wall(W / 2, -D / 2, W / 2, D / 2); // right
      wall(-W / 2, -D / 2, W / 2, -D / 2, 0.38, 0.62); // front, with the doorway
      // A fallen lintel and some rubble inside.
      parts.push({ shape: "box", size: [1.6, 0.3, 0.35], pos: [0.4, 0.15, -D / 2 + 0.9], rot: [0, 0.5, 0], color: shade(STONE, 0.75) });
      for (let i = 0; i < 4; i++) parts.push({ shape: "rock", size: [j(0.25, 0.3), 0.15, j(0.25, 0.3)], pos: [(rng() - 0.5) * (W - 1.5), 0.07, (rng() - 0.5) * (D - 1.5)], color: stoneColor() });
      break;
    }
    case "totem": {
      const h = j(4.4, 0.1); // tall enough to be seen over the undergrowth from the path
      parts.push({ shape: "cyl", size: [0.55, h, 0.45], pos: [0, h / 2, 0], color: OLD_WOOD, sides: 8 });
      let y = 0.7;
      for (let i = 0; i < 5; i++) {
        const bh = j(0.5, 0.2);
        parts.push({ shape: "box", size: [j(0.62, 0.15), bh, j(0.56, 0.15)], pos: [0, y + bh / 2, 0], rot: [0, rng() * 0.5, 0], color: shade(WOOD, 0.8 + rng() * 0.35) });
        y += bh + 0.12;
      }
      parts.push({ shape: "box", size: [1.6, 0.14, 0.3], pos: [0, h - 0.5, 0], color: WOOD }); // outstretched wings
      parts.push({ shape: "cyl", size: [0.7, 0.4, 0.05], pos: [0, h + 0.15, 0], color: shade(WOOD, 0.9), sides: 8 });
      solids.push({ x: 0, z: 0, r: 0.4 });
      break;
    }
    case "well": {
      const R = 0.95;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        parts.push({ shape: "box", size: [0.58, j(0.75, 0.1), 0.32], pos: [Math.sin(a) * R, 0.37, Math.cos(a) * R], rot: [0, a, 0], color: stoneColor() });
      }
      parts.push({ shape: "cyl", size: [1.5, 0.05, 1.5], pos: [0, 0.55, 0], color: [0.08, 0.09, 0.08], sides: 12 }); // dark water
      for (const s of [-1, 1]) parts.push({ shape: "box", size: [0.14, 2.0, 0.14], pos: [s * 1.1, 1.0, 0], color: OLD_WOOD });
      parts.push({ shape: "box", size: [2.4, 0.12, 0.12], pos: [0, 1.95, 0], color: OLD_WOOD });
      for (const s of [-1, 1]) parts.push({ shape: "box", size: [2.6, 0.06, 0.95], pos: [0, 2.2, s * 0.38], rot: [s * 0.55, 0, 0], color: shade(WOOD, 0.85) });
      solids.push({ x: 0, z: 0, r: 1.25 });
      break;
    }
    case "bench": {
      for (const s of [-1, 1]) parts.push({ shape: "cyl", size: [0.38, 0.45, 0.36], pos: [s * 0.75, 0.22, 0], color: OLD_WOOD, sides: 7 });
      parts.push({ shape: "box", size: [2.0, 0.08, 0.45], pos: [0, 0.48, 0], color: WOOD });
      parts.push({ shape: "box", size: [2.0, 0.42, 0.07], pos: [0, 0.85, 0.24], rot: [-0.12, 0, 0], color: shade(WOOD, 0.95) });
      for (const s of [-1, 1]) parts.push({ shape: "box", size: [0.08, 0.6, 0.08], pos: [s * 0.9, 0.75, 0.24], color: OLD_WOOD });
      solids.push({ x: -0.6, z: 0, r: 0.35 }, { x: 0.6, z: 0, r: 0.35 });
      break;
    }
    case "shrine": {
      // A small wayside shrine (the built stand-in): a stone base, a wooden box, a little roof.
      parts.push({ shape: "box", size: [1.1, 0.9, 0.9], pos: [0, 0.45, 0], color: stoneColor() });
      parts.push({ shape: "box", size: [0.8, 0.8, 0.7], pos: [0, 1.3, 0], color: OLD_WOOD });
      for (const sd of [-1, 1]) parts.push({ shape: "box", size: [0.65, 0.07, 1.0], pos: [sd * 0.26, 1.9, 0], rot: [0, 0, -sd * 0.6], color: shade(WOOD, 0.8) });
      solids.push({ x: 0, z: 0, r: 0.65 });
      break;
    }
    case "camp": {
      for (const sd of [-1, 1]) parts.push({ shape: "box", size: [1.6, 0.06, 2.2], pos: [sd * 0.6, 0.75, 1.6], rot: [0, 0, sd * 0.75], color: [0.45, 0.5, 0.36] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        parts.push({ shape: "rock", size: [0.16, 0.1, 0.14], pos: [Math.sin(a) * 0.45, 0.05, -1.1 + Math.cos(a) * 0.45], color: stoneColor() });
      }
      parts.push({ shape: "cyl", size: [0.4, 1.6, 0.4], pos: [-1.7, 0.2, -0.9], rot: [0, 0.25, Math.PI / 2], color: OLD_WOOD, sides: 7 });
      solids.push({ x: 0.3, z: 1.6, r: 1.1 });
      break;
    }
    case "columns": {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + 0.3;
        const h = rng() < 0.45 ? j(2.0, 0.3) : 3.4;
        parts.push({ shape: "cyl", size: [0.6, h, 0.55], pos: [Math.sin(a) * 2.8, h / 2, Math.cos(a) * 2.8], color: shade(STONE, 1.1), sides: 8 });
        solids.push({ x: Math.sin(a) * 2.8, z: Math.cos(a) * 2.8, r: 0.35 });
      }
      parts.push({ shape: "box", size: [0.9, 0.9, 0.9], pos: [0, 0.45, 0], color: shade(STONE, 1.1) });
      solids.push({ x: 0, z: 0, r: 0.6 });
      break;
    }
    case "spring":
      for (let i = 0; i < 5; i++) {
        const a = (-90 + 45 * i) * (Math.PI / 180);
        parts.push({ shape: "rock", size: [0.5, 0.35, 0.45], pos: [Math.sin(a) * 3.2, 0.15, Math.cos(a) * 3.2], color: stoneColor() });
      }
      break;
    case "bridge":
      parts.push({ shape: "box", size: [1.6, 0.12, 3.4], pos: [0, 0.12, 0], color: WOOD });
      for (const sd of [-1, 1]) parts.push({ shape: "box", size: [0.08, 0.9, 3.4], pos: [sd * 0.78, 0.6, 0], color: OLD_WOOD });
      break;
    case "statue": {
      // A figure on a plinth (the built stand-in for the premade statue).
      parts.push({ shape: "box", size: [1.2, 0.6, 1.0], pos: [0, 0.3, 0], color: stoneColor() });
      parts.push({ shape: "cyl", size: [0.7, 1.4, 0.45], pos: [0, 1.3, 0], color: stoneColor(), sides: 7 });
      parts.push({ shape: "rock", size: [0.22, 0.27, 0.22], pos: [0, 2.15, 0], color: stoneColor() });
      solids.push({ x: 0, z: 0, r: 0.7 });
      break;
    }
    case "hut": {
      // A small closed cottage (the built stand-in for the premade house).
      parts.push({ shape: "box", size: [4.4, 2.4, 5.6], pos: [0, 1.2, 0], color: shade(STONE, 0.9) });
      for (const s of [-1, 1]) parts.push({ shape: "box", size: [3.0, 0.12, 6.0], pos: [s * 1.1, 3.0, 0], rot: [0, 0, -s * 0.62], color: shade(OLD_WOOD, 0.8) });
      parts.push({ shape: "box", size: [1.0, 1.9, 0.08], pos: [0, 0.95, -2.82], color: WOOD });
      solids.push(...footprintSolids(4.4, 5.6, false));
      break;
    }
    case "shelter": {
      // An open-fronted woodsman's shelter (front at −z): walk in and read the back wall.
      const W = 3.0;
      const D = 2.4;
      for (const s of [-1, 1]) {
        parts.push({ shape: "box", size: [0.12, 2.1, D], pos: [s * W / 2, 1.05, 0], color: shade(WOOD, 0.85 + rng() * 0.2) });
        for (let k = 0; k < 3; k++) solids.push({ x: s * W / 2, z: -D / 2 + (k + 0.5) * (D / 3), r: 0.3 });
      }
      parts.push({ shape: "box", size: [W, 2.5, 0.12], pos: [0, 1.25, D / 2], color: shade(WOOD, 0.9) });
      for (let k = 0; k < 4; k++) solids.push({ x: -W / 2 + (k + 0.5) * (W / 4), z: D / 2, r: 0.3 });
      parts.push({ shape: "box", size: [W + 0.5, 0.1, D + 0.7], pos: [0, 2.35, -0.05], rot: [-0.2, 0, 0], color: shade(OLD_WOOD, 0.85) });
      parts.push({ shape: "box", size: [W - 0.4, 0.06, 0.6], pos: [0, 0.45, D / 2 - 0.4], color: WOOD }); // a bench inside
      break;
    }
  }
  return { parts, solids };
}

/** Turn a point in a find's own frame into the world. */
export function toWorld(f: { x: number; z: number; rot: number }, lx: number, lz: number): Point {
  const c = Math.cos(f.rot);
  const s = Math.sin(f.rot);
  return { x: f.x + lx * c + lz * s, z: f.z - lx * s + lz * c };
}

/** The circles that block the way, in the world. */
export function findSolids(f: Find): Solid[] {
  return findShape(f.kind, f.seed).solids.map((s) => ({ ...toWorld(f, s.x, s.z), r: s.r }));
}

function shuffle<T>(items: readonly T[], rng: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.floor(rng() * (i + 1));
    [out[i], out[k]] = [out[k], out[i]];
  }
  return out;
}

const CLEAR: Record<FindKind, number> = { stone: 5, circle: 7, cairn: 4.5, ruin: 7, totem: 4.5, well: 5, bench: 4.5, shelter: 5.5, statue: 4.5, hut: 11, shrine: 4.5, camp: 6, columns: 6.5, spring: 5, bridge: 0 };

/** Where each find stands and what it says (the map is already made; this adds nothing to it). */
export function placeFinds(map: ExploreMap, tuning: Tuning): Find[] {
  const ft = tuning.explore.finds;
  const rng = createRng(map.seed * 7 + 3);
  const all = texts.texts as FindText[];
  // A different order of texts and of objects each visit; the kinds go round so all of them are used before any repeats.
  const order = shuffle(all, rng);
  const kinds = shuffle(FIND_KINDS.filter((k) => !(ft.leaveOut as string[]).includes(k)), rng);
  const spots: Array<{ x: number; z: number; face: number }> = [];
  const free = (x: number, z: number) =>
    Math.hypot(x, z) >= ft.minFromStart &&
    Math.hypot(x, z) <= Math.min(...map.edge) - ft.insideEdge &&
    spots.every((s) => Math.hypot(s.x - x, s.z - z) >= ft.minGap) &&
    pathDistance(map, x, z) >= ft.besidePath - 0.5 &&
    (!map.stream || streamDistance(map.stream, x, z, tuning) > ft.awayFromWater);
  // The glades away from the paths: one in each (the first glades are the start and those on the paths).
  for (const g of map.glades.slice(1 + map.paths.length)) if (free(g.x, g.z)) spots.push({ x: g.x, z: g.z, face: rng() * TAU });
  // Then beside the paths, turning in turn round the paths, a little way off to one side and facing the path.
  for (let round = 0; spots.length < order.length && round < 12; round++) {
    for (const path of map.paths) {
      if (spots.length >= order.length) break;
      const i = Math.floor(path.length * (0.12 + 0.76 * rng()));
      const a = path[Math.max(0, i - 1)];
      const b = path[Math.min(path.length - 1, i + 1)];
      const along = Math.atan2(b.x - a.x, b.z - a.z);
      const side = rng() < 0.5 ? -1 : 1;
      const off = along + (side * Math.PI) / 2;
      // A big one (the cottage) stands further back, so it never reaches the path.
      const back = ft.besidePath + Math.max(0, CLEAR[kinds[spots.length % kinds.length]] - 7);
      const x = path[i].x + Math.sin(off) * back;
      const z = path[i].z + Math.cos(off) * back;
      if (free(x, z)) spots.push({ x, z, face: off }); // its front (−z) faces back to the path
    }
  }
  return spots.slice(0, order.length).map((s, i) => {
    const kind = kinds[i % kinds.length];
    return { x: s.x, z: s.z, rot: s.face, kind, text: order[i], where: (texts.where as Record<string, string>)[kind] ?? "", seed: (map.seed * 31 + i * 977) % 2147483000, clear: CLEAR[kind] };
  });
}

/** A signpost near the start of each path, beside it, pointing out along it (`heading`: Babylon yaw of the way out). */
export interface Signpost extends Point {
  heading: number;
  /** Which side of the path it stands on (−1 left, 1 right, looking out). */
  side: number;
}

export function signposts(map: ExploreMap, tuning: Tuning): Signpost[] {
  const t = tuning.explore.finds.signs;
  const out: Signpost[] = [];
  for (const path of map.paths) {
    let walked = 0;
    let k = 1;
    while (k < path.length - 1 && walked + Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z) < t.along) {
      walked += Math.hypot(path[k].x - path[k - 1].x, path[k].z - path[k - 1].z);
      k++;
    }
    const a = path[k - 1];
    const b = path[k];
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    const f = Math.min(1, (t.along - walked) / (Math.hypot(b.x - a.x, b.z - a.z) || 1));
    const cx = a.x + (b.x - a.x) * f;
    const cz = a.z + (b.z - a.z) * f;
    // Either side of the path (right of the heading is (cos h, −sin h)): the one further from other paths and other signs.
    const sides = [1, -1].map((side) => {
      const x = cx + side * Math.cos(heading) * t.beside;
      const z = cz - side * Math.sin(heading) * t.beside;
      const nearSign = Math.min(Infinity, ...out.map((o) => Math.hypot(o.x - x, o.z - z)));
      const onPath = pathDistance(map, x, z) < t.beside - 0.2; // standing on another path
      return { x, z, side, nearSign, onPath };
    });
    const ok = sides.filter((c) => !c.onPath).sort((p, q) => q.nearSign - p.nearSign);
    const best = ok[0];
    // Where two paths leave the start together, one sign does for both.
    if (!best || best.nearSign < t.minApart) continue;
    out.push({ x: best.x, z: best.z, heading, side: best.side });
  }
  return out;
}

/** The stones round the brook's spring and its footbridges, as finds with no words (drawn and made solid like finds, never read). */
export function streamProps(map: ExploreMap, tuning: Tuning): Find[] {
  const stream = map.stream;
  if (!stream) return [];
  const blank = (id: string): FindText => ({ id, title: "", body: [] });
  const out: Find[] = [{ x: stream.pool.x, z: stream.pool.z, rot: stream.pool.flow + Math.PI, kind: "spring", text: blank("spring"), where: "", seed: map.seed % 100000, clear: CLEAR.spring }];
  // The bridge's length lies along the path (`bridgeTurn` sets which way the model is turned to do that).
  stream.bridges.forEach((b, i) => out.push({ x: b.x, z: b.z, rot: b.heading + tuning.explore.stream.bridgeTurn, kind: "bridge", text: blank(`bridge-${i}`), where: "", seed: i, clear: 0 }));
  return out;
}

/** Inside a find with a floor (the cottage, the ruin, the shelter): no grass or flowers grow there. */
const FLOORED: ReadonlySet<FindKind> = new Set(["hut", "ruin", "shelter"]);
export function insideFind(finds: readonly Find[], x: number, z: number): boolean {
  return finds.some((f) => FLOORED.has(f.kind) && Math.hypot(f.x - x, f.z - z) < f.clear * 0.6);
}

/** Is (x, z) kept clear for a find (no tree, bush or rock)? */
export function nearFind(finds: readonly Find[], x: number, z: number, extra = 0): boolean {
  return finds.some((f) => Math.hypot(f.x - x, f.z - z) < f.clear + extra);
}

/**
 * Which find's words show now: the nearest within `readDistance`; once showing, it stays until the player is beyond `hideDistance`
 * (so the words do not flicker at the edge).
 */
export function readingFind(finds: readonly Find[], x: number, z: number, showing: Find | null, tuning: Tuning): Find | null {
  const ft = tuning.explore.finds;
  // Measured from roughly the object's edge, so a big one (the cottage) reads and hides at the same walk from its walls.
  if (showing && Math.hypot(showing.x - x, showing.z - z) - showing.clear * 0.4 < ft.hideDistance) return showing;
  let best: Find | null = null;
  let bestD = ft.readDistance;
  for (const f of finds) {
    const d = Math.hypot(f.x - x, f.z - z) - f.clear * 0.4;
    if (d < bestD) {
      best = f;
      bestD = d;
    }
  }
  return best;
}
