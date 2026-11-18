/**
 * Collision from a model's own shape (pure, tested): slice its triangles with a horizontal plane and turn the outline into small
 * circles the player goes round, like trunks. So a cottage's walls block exactly where they stand and its doorway is open because
 * the model's doorway is open (a box round the whole model blocked the door and let the player walk through walls under the eaves).
 */

export type Segment = [number, number, number, number]; // x0, z0, x1, z1

/** Where the triangles cross the plane at height `y`: one segment per triangle that straddles it. */
export function sliceAt(pos: ArrayLike<number>, ind: ArrayLike<number>, y: number): Segment[] {
  const out: Segment[] = [];
  for (let t = 0; t + 2 < ind.length; t += 3) {
    const pts: number[] = [];
    for (let e = 0; e < 3; e++) {
      const a = ind[t + e] * 3;
      const b = ind[t + ((e + 1) % 3)] * 3;
      const ya = pos[a + 1] - y;
      const yb = pos[b + 1] - y;
      if ((ya < 0 && yb >= 0) || (ya >= 0 && yb < 0)) {
        const k = ya / (ya - yb);
        pts.push(pos[a] + (pos[b] - pos[a]) * k, pos[a + 2] + (pos[b + 2] - pos[a + 2]) * k);
      }
    }
    if (pts.length >= 4) out.push([pts[0], pts[1], pts[2], pts[3]]);
  }
  return out;
}

/**
 * Circles along the segments, `spacing` apart, each of radius `r`, with no two in the same `cell` (so a thick wall's two faces and
 * the many small triangles of a model do not pile up thousands of circles).
 */
export function segmentsToSolids(segs: readonly Segment[], spacing = 0.35, r = 0.22, cell = 0.3): Array<{ x: number; z: number; r: number }> {
  const seen = new Set<string>();
  const out: Array<{ x: number; z: number; r: number }> = [];
  for (const [x0, z0, x1, z1] of segs) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.ceil(len / spacing));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n;
      const z = z0 + ((z1 - z0) * i) / n;
      const key = `${Math.round(x / cell)},${Math.round(z / cell)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ x, z, r });
    }
  }
  return out;
}
