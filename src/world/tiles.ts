/**
 * Endless forest (GDD: Mechanics → Endless forest). The world is a grid of
 * 40 m tiles; only a block around the player exists, and trees for each tile
 * are generated deterministically from the tile's coordinates, so tiles that
 * scroll out of view simply vanish and new ones appear ahead. There is no edge.
 * Pure TypeScript (no Babylon), tested in Node.
 */
import { createRng } from "../audio/rng";

export interface Tree {
  x: number;
  z: number;
  /** Trunk scale multiplier (thickness), 0.8–1.3. */
  scale: number;
  /** Stable 0–1 value used to thin trees out near the forest edge. */
  r: number;
}

export interface TileConfig {
  tileSize: number;
  treesPerTile: number;
  /** Keep this radius around the world origin clear at the start. */
  clearingRadius: number;
  /** No two trunks closer than this many metres (so crowns do not pass through each other); 0 or missing for none. */
  minSpacing?: number;
}

export function tileOf(v: number, tileSize: number): number {
  return Math.floor(v / tileSize);
}

function hashTile(cx: number, cz: number, seed: number): number {
  let h = (Math.imul(cx, 374761393) + Math.imul(cz, 668265263) + Math.imul(seed, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

export function treesForTile(cx: number, cz: number, cfg: TileConfig, seed = 1): Tree[] {
  const rng = createRng(hashTile(cx, cz, seed));
  const trees: Tree[] = [];
  for (let i = 0; i < cfg.treesPerTile; i++) {
    const x = (cx + rng()) * cfg.tileSize;
    const z = (cz + rng()) * cfg.tileSize;
    const scale = 0.8 + rng() * 0.5;
    const r = rng();
    if (Math.hypot(x, z) < cfg.clearingRadius) continue;
    trees.push({ x, z, scale, r });
  }
  return trees;
}

/**
 * Trees in the (2r+1)² block of tiles centred on the player's tile. With `minSpacing`, trees too close to a
 * better-placed one are dropped (the ones thinned out first at the forest edge go first), so neighbouring
 * crowns do not pass through each other, even across tile borders. The same trees win every time.
 */
export function treesAround(px: number, pz: number, cfg: TileConfig, radiusTiles = 1, seed = 1): Tree[] {
  const cx = tileOf(px, cfg.tileSize);
  const cz = tileOf(pz, cfg.tileSize);
  const all: Tree[] = [];
  for (let dx = -radiusTiles; dx <= radiusTiles; dx++)
    for (let dz = -radiusTiles; dz <= radiusTiles; dz++) all.push(...treesForTile(cx + dx, cz + dz, cfg, seed));
  const gap = cfg.minSpacing ?? 0;
  if (gap <= 0) return all;
  all.sort((a, b) => a.r - b.r || a.x - b.x || a.z - b.z);
  const kept: Tree[] = [];
  const cell = gap;
  const grid = new Map<string, Tree[]>();
  const key = (x: number, z: number) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  for (const t of all) {
    const gx = Math.floor(t.x / cell);
    const gz = Math.floor(t.z / cell);
    let clear = true;
    for (let i = -1; i <= 1 && clear; i++)
      for (let j = -1; j <= 1 && clear; j++) {
        for (const o of grid.get(`${gx + i},${gz + j}`) ?? []) {
          // Closer than the gap, allowing for how thick the two trunks are.
          if (Math.hypot(o.x - t.x, o.z - t.z) < gap * (0.8 + 0.2 * (o.scale + t.scale) / 2)) {
            clear = false;
            break;
          }
        }
      }
    if (!clear) continue;
    kept.push(t);
    const k = key(t.x, t.z);
    (grid.get(k) ?? grid.set(k, []).get(k)!).push(t);
  }
  return kept;
}

/**
 * Push the player out of any trunk they overlap. Because it only removes the
 * part of the movement that goes into the trunk, the player slides around trees
 * instead of stopping dead (GDD: Accessibility, "no getting stuck").
 */
export interface Flower {
  x: number;
  z: number;
  /** 0–1 index into the flower palette. */
  hue: number;
  size: number;
}

/** Wildflowers for a tile, generated from its coordinates (used in the field). */
export function flowersForTile(cx: number, cz: number, count: number, tileSize: number, seed = 7): Flower[] {
  const rng = createRng(hashTile(cx, cz, seed));
  const out: Flower[] = [];
  for (let i = 0; i < count; i++) {
    out.push({ x: (cx + rng()) * tileSize, z: (cz + rng()) * tileSize, hue: rng(), size: 0.7 + rng() * 0.6 });
  }
  return out;
}

export function resolveTrunks(
  pos: { x: number; z: number },
  trees: readonly Tree[],
  trunkRadius: number,
  playerRadius: number,
): void {
  for (let pass = 0; pass < 4; pass++) {
    for (const t of trees) {
      const r = trunkRadius * t.scale + playerRadius;
      const dx = pos.x - t.x;
      const dz = pos.z - t.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      const d = Math.sqrt(d2) || 1e-6;
      pos.x = t.x + (dx / d) * r;
      pos.z = t.z + (dz / d) * r;
    }
  }
}

/**
 * Steer a walker around trunks ahead of it. Pushing out of a trunk (resolveTrunks) is not
 * enough on its own: a guide heading straight at a trunk is pushed straight back and sits
 * there, stuck. So look ahead and, if the way is blocked, pick the heading closest to the
 * wanted one that is clear for the whole look-ahead distance. If nothing is fully clear
 * (a pocket of trunks), take the heading with the most room. Returns a unit direction.
 */
export function steerAround(
  x: number,
  z: number,
  dx: number,
  dz: number,
  trees: readonly Tree[],
  trunkRadius: number,
  bodyRadius: number,
  lookAhead: number,
  margin: number,
): { x: number; z: number } {
  // How far can we go along (ux, uz) before a trunk is in the way? (lookAhead if clear)
  const room = (ux: number, uz: number): number => {
    let free = lookAhead;
    for (const t of trees) {
      const rx = t.x - x;
      const rz = t.z - z;
      const along = rx * ux + rz * uz;
      if (along <= 0 || along >= free) continue;
      const lateral = -rx * uz + rz * ux;
      if (Math.abs(lateral) < trunkRadius * t.scale + bodyRadius + margin) free = along;
    }
    return free;
  };
  if (room(dx, dz) >= lookAhead) return { x: dx, z: dz };

  let best = { x: dx, z: dz };
  let bestRoom = -1;
  for (const deg of [20, -20, 40, -40, 60, -60, 80, -80, 100, -100, 130, -130]) {
    const a = (deg * Math.PI) / 180;
    const ux = dx * Math.cos(a) - dz * Math.sin(a);
    const uz = dz * Math.cos(a) + dx * Math.sin(a);
    const r = room(ux, uz);
    if (r >= lookAhead) return { x: ux, z: uz }; // the clear heading nearest the wanted one
    if (r > bestRoom) {
      bestRoom = r;
      best = { x: ux, z: uz };
    }
  }
  return best;
}
