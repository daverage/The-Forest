/**
 * Explore's brook (pure, tested; GDD: Explore): made with the map at load, from the visit's seed. It rises at a spring
 * somewhere in the wood, away from the start and the paths (but within reach of one), in a pool, and winds across the forest (first sideways, so it
 * meets at least one footpath, then out) until it runs into the meadow. Wherever it crosses a footpath there is a footbridge. Nothing
 * grows in the water; grass may grow on its banks. The water is shallow: it does not block the player.
 */
import type { Tuning } from "../state/StateModel";
import { createRng } from "../audio/rng";
import type { Point } from "./exploreMap";
import type { Cover, Tuft } from "./scatter";

export interface Bridge extends Point {
  /** The path's heading where it crosses (Babylon yaw). */
  heading: number;
}

export interface Stream {
  /** From the spring, downstream to well out in the meadow. */
  points: Point[];
  /** The spring's pool (the stream's first point), and which way the water flows out of it (Babylon yaw). */
  pool: Point & { flow: number };
  bridges: Bridge[];
}

interface MapLike {
  seed: number;
  edge: number[];
  paths: Point[][];
}

const TAU = Math.PI * 2;

function edgeAt(map: MapLike, x: number, z: number): number {
  const n = map.edge.length;
  const t = ((((Math.atan2(x, z) / TAU) % 1) + 1) % 1) * n;
  const i = Math.floor(t) % n;
  const f = t - Math.floor(t);
  return map.edge[i] * (1 - f) + map.edge[(i + 1) % n] * f;
}

function toSegment(px: number, pz: number, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz || 1e-9;
  const k = Math.max(0, Math.min(1, ((px - a.x) * dx + (pz - a.z) * dz) / len2));
  return Math.hypot(a.x + dx * k - px, a.z + dz * k - pz);
}

/** Distance from a point to a polyline (brute force; used at load and in tests, not per frame). */
function toLine(px: number, pz: number, line: readonly Point[]): number {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, toSegment(px, pz, line[i - 1], line[i]));
  return best;
}

/** Where segment ab crosses segment cd, if it does. */
function crossing(a: Point, b: Point, c: Point, d: Point): Point | null {
  const r = { x: b.x - a.x, z: b.z - a.z };
  const s = { x: d.x - c.x, z: d.z - c.z };
  const den = r.x * s.z - r.z * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.z - (c.z - a.z) * s.x) / den;
  const u = ((c.x - a.x) * r.z - (c.z - a.z) * r.x) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + r.x * t, z: a.z + r.z * t } : null;
}

export function generateStream(map: MapLike, tuning: Tuning): Stream | null {
  const st = tuning.explore.stream;
  const rng = createRng(map.seed * 13 + 5);
  // The spring: somewhere between the start and the edge, well away from every path.
  let pool: Point | null = null;
  for (let tries = 0; tries < 300 && !pool; tries++) {
    const a = rng() * TAU;
    const r = st.headRadius[0] + rng() * (st.headRadius[1] - st.headRadius[0]);
    const p = { x: Math.sin(a) * r, z: Math.cos(a) * r };
    // Away from every path, but not so far that the brook would never reach one.
    const near = Math.min(...map.paths.map((path) => toLine(p.x, p.z, path)));
    if (near > st.headFromPaths && near < st.headNearPath) pool = p;
  }
  if (!pool) return null;
  // Downstream: first across the wood (so it meets a path), turning outwards more and more, until it is well into the meadow.
  // Sideways towards whichever path is nearer round the ring, so the brook meets one (and gets a bridge where walkers will find it).
  const r0 = Math.hypot(pool.x, pool.z);
  const a0 = Math.atan2(pool.x, pool.z);
  const turnTo = (sd: number) =>
    Math.min(
      ...map.paths.map((path) => {
        const at = path.reduce((best, q) => (Math.abs(Math.hypot(q.x, q.z) - r0) < Math.abs(Math.hypot(best.x, best.z) - r0) ? q : best), path[0]);
        return ((((Math.atan2(at.x, at.z) - a0) * sd) % TAU) + TAU) % TAU;
      }),
    );
  const side = turnTo(1) <= turnTo(-1) ? 1 : -1;
  const p1 = rng() * TAU;
  const p2 = rng() * TAU;
  let x = pool.x;
  let z = pool.z;
  let heading = Math.atan2(x, z) + side * st.startAcrossDeg * (Math.PI / 180);
  const points: Point[] = [{ x, z }];
  const flow = heading;
  for (let s = st.step; s < st.maxLength; s += st.step) {
    const radial = Math.atan2(x, z);
    const outward = Math.min(1, s / st.turnOutMetres);
    // Ease the heading towards straight out (by the shorter way round), with a gentle meander on top.
    const diff = Math.atan2(Math.sin(radial - heading), Math.cos(radial - heading));
    heading += diff * outward * st.turnRate + st.meander * (Math.sin(s / 23 + p1) + 0.5 * Math.sin(s / 9 + p2)) * (st.step / 10);
    x += Math.sin(heading) * st.step;
    z += Math.cos(heading) * st.step;
    points.push({ x, z });
    if (Math.hypot(x, z) > edgeAt(map, x, z) + st.intoMeadow) break;
  }
  // A footbridge wherever it crosses a path (one per crossing, however the two lines wiggle there).
  const bridges: Bridge[] = [];
  for (const path of map.paths)
    for (let i = 1; i < path.length; i++)
      for (let j = 1; j < points.length; j++) {
        const c = crossing(path[i - 1], path[i], points[j - 1], points[j]);
        if (!c || bridges.some((b) => Math.hypot(b.x - c.x, b.z - c.z) < st.bridgeApart)) continue;
        bridges.push({ ...c, heading: Math.atan2(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z) });
      }
  return { points, pool: { ...pool, flow }, bridges };
}

/** Segments of the stream by grid cell (built once per stream), so a distance check looks only at segments nearby. */
const CELL = 32;
const grids = new WeakMap<Stream, Map<string, Array<[Point, Point]>>>();
function gridOf(stream: Stream): Map<string, Array<[Point, Point]>> {
  let grid = grids.get(stream);
  if (grid) return grid;
  grid = new Map();
  const pts = stream.points;
  for (let i = 1; i < pts.length; i++) {
    const keys = new Set([`${Math.floor(pts[i - 1].x / CELL)},${Math.floor(pts[i - 1].z / CELL)}`, `${Math.floor(pts[i].x / CELL)},${Math.floor(pts[i].z / CELL)}`]);
    for (const k of keys) (grid.get(k) ?? grid.set(k, []).get(k)!).push([pts[i - 1], pts[i]]);
  }
  grids.set(stream, grid);
  return grid;
}

/**
 * The nearest point on the stream's centre line, and how far it is (exact up to 32 m; further may say Infinity). `poolExtra`: how much
 * wider than the stream the pool is, so the pool counts as water too.
 */
export function nearestOnStream(stream: Stream, x: number, z: number, poolExtra = 0): { x: number; z: number; d: number } {
  const grid = gridOf(stream);
  const cx = Math.floor(x / CELL);
  const cz = Math.floor(z / CELL);
  let best = { x: 0, z: 0, d: Infinity };
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++)
      for (const [a, b] of grid.get(`${cx + i},${cz + j}`) ?? []) {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len2 = dx * dx + dz * dz || 1e-9;
        const k = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / len2));
        const px = a.x + dx * k;
        const pz = a.z + dz * k;
        const d = Math.hypot(px - x, pz - z);
        if (d < best.d) best = { x: px, z: pz, d };
      }
  // The pool is wider than the stream.
  const dp = Math.hypot(stream.pool.x - x, stream.pool.z - z) - poolExtra;
  if (dp < best.d) best = { x: stream.pool.x, z: stream.pool.z, d: Math.max(0, dp) };
  return best;
}

/** How far (x, z) is from the water's edge: negative in the water. */
export function streamDistance(stream: Stream, x: number, z: number, tuning: Tuning): number {
  const st = tuning.explore.stream;
  return nearestOnStream(stream, x, z, st.poolRadius - st.halfWidth).d - st.halfWidth;
}

/**
 * Plants along the top of both banks (and round the spring): a band of long grass and, here and there, ferns, so the brook's edges
 * are soft and green like a real one's rather than a clean line. Just outside the hole cut for the channel, so they stand on the floor.
 */
export function bankPlants(stream: Stream, tuning: Tuning): { tufts: Tuft[]; ferns: Cover[] } {
  const st = tuning.explore.stream;
  const rng = createRng(Math.floor(stream.pool.x * 1000 + stream.pool.z) | 0);
  const edge = st.halfWidth + st.bankWidth + 0.1;
  const tufts: Tuft[] = [];
  const ferns: Cover[] = [];
  const pts = stream.points;
  let toFern = 2;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const rx = (b.z - a.z) / len;
    const rz = -(b.x - a.x) / len;
    for (let s = 0; s < len; s += st.bankTuftSpacing) {
      const f = s / len;
      for (const side of [-1, 1]) {
        const d = edge + rng() * st.bankBand;
        tufts.push({ x: a.x + (b.x - a.x) * f + side * rx * d, z: a.z + (b.z - a.z) * f + side * rz * d, scale: 0.9 + rng() * 0.9, rot: rng() * Math.PI * 2, shade: rng() });
      }
      toFern -= st.bankTuftSpacing;
      if (toFern <= 0) {
        toFern = st.bankFernEvery * (0.5 + rng());
        const side = rng() < 0.5 ? -1 : 1;
        const d = edge + 0.3 + rng() * st.bankBand;
        ferns.push({ x: a.x + (b.x - a.x) * f + side * rx * d, z: a.z + (b.z - a.z) * f + side * rz * d, kind: "fern", scale: 0.9 + rng() * 0.5, rot: rng() * Math.PI * 2, r: 0, shade: rng() });
      }
    }
  }
  const pr = st.poolRadius + st.bankWidth + 0.1;
  for (let k = 0; k < 60; k++) {
    const a = rng() * Math.PI * 2;
    const d = pr + rng() * st.bankBand;
    tufts.push({ x: stream.pool.x + Math.sin(a) * d, z: stream.pool.z + Math.cos(a) * d, scale: 0.9 + rng() * 0.9, rot: rng() * Math.PI * 2, shade: rng() });
  }
  return { tufts, ferns };
}

