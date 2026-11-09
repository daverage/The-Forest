/**
 * Meadow wildflowers, built from simple shapes: six kinds, each with a stem (and leaves) so it stands up out of the grass
 * instead of lying on it. Pure geometry (no Babylon), so it is tested in Node. Each kind is a flat list of triangles with vertex
 * colours, standing at the origin and facing up; the scenery draws every kind as one thin-instanced mesh.
 */

export interface FlowerGeometry {
  positions: number[];
  normals: number[];
  colors: number[];
  indices: number[];
}

export type FlowerKind = "daisy" | "buttercup" | "poppy" | "cornflower" | "lupin" | "clover";

/** How common each kind is: the cumulative share, in the order below (a flower's `hue`, 0 to 1, picks its kind). */
export const FLOWER_KINDS: ReadonlyArray<{ kind: FlowerKind; upTo: number; height: number }> = [
  { kind: "daisy", upTo: 0.24, height: 0.4 },
  { kind: "buttercup", upTo: 0.46, height: 0.3 },
  { kind: "poppy", upTo: 0.6, height: 0.52 },
  { kind: "cornflower", upTo: 0.76, height: 0.58 },
  { kind: "lupin", upTo: 0.86, height: 0.8 },
  { kind: "clover", upTo: 1, height: 0.2 },
];

export function kindOfFlower(hue: number): number {
  const h = Math.min(0.9999, Math.max(0, hue));
  return FLOWER_KINDS.findIndex((k) => h < k.upTo);
}

type Rgb = [number, number, number];

class Builder {
  readonly g: FlowerGeometry = { positions: [], normals: [], colors: [], indices: [] };
  /** A triangle with a flat normal, one colour. */
  tri(a: number[], b: number[], c: number[], col: Rgb, shade: [number, number, number] = [1, 1, 1]): void {
    const o = this.g.positions.length / 3;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    n = [n[0] / len, n[1] / len, n[2] / len];
    // Seen from either side, the lit side is the upper one.
    if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
    [a, b, c].forEach((p, i) => {
      this.g.positions.push(p[0], p[1], p[2]);
      this.g.normals.push(n[0] * 0.6, 0.6 + n[1] * 0.4, n[2] * 0.6);
      this.g.colors.push(col[0] * shade[i], col[1] * shade[i], col[2] * shade[i], 1);
    });
    this.g.indices.push(o, o + 1, o + 2);
  }
  quad(a: number[], b: number[], c: number[], d: number[], col: Rgb, shade: [number, number, number, number] = [1, 1, 1, 1]): void {
    this.tri(a, b, c, col, [shade[0], shade[1], shade[2]]);
    this.tri(a, c, d, col, [shade[0], shade[2], shade[3]]);
  }
}

const STEM: Rgb = [0.3, 0.52, 0.16];
const LEAF: Rgb = [0.24, 0.45, 0.13];

/** A stem as two crossed, slightly tapering flat strips (so it reads from every side), with a bend towards +x at the top. */
function stem(b: Builder, height: number, bend: number): void {
  const at = (t: number) => [bend * t * t * height, t * height] as const;
  const segs = 3;
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const [x0, y0] = at(t0);
    const [x1, y1] = at(t1);
    const w0 = 0.011 * (1 - 0.4 * t0);
    const w1 = 0.011 * (1 - 0.4 * t1);
    const shade0 = 0.8 + 0.2 * t0;
    const shade1 = 0.8 + 0.2 * t1;
    b.quad([x0 - w0, y0, 0], [x0 + w0, y0, 0], [x1 + w1, y1, 0], [x1 - w1, y1, 0], STEM, [shade0, shade0, shade1, shade1]);
    b.quad([x0, y0, -w0], [x0, y0, w0], [x1, y1, w1], [x1, y1, -w1], STEM, [shade0, shade0, shade1, shade1]);
  }
}

/** A pair of narrow leaves low on the stem, reaching out and up. */
function leaves(b: Builder, height: number, size: number, bend: number): void {
  for (const dir of [1, -1]) {
    const y = height * 0.22;
    const x = bend * 0.22 * 0.22 * height;
    const tip = [x + dir * size, y + size * 0.55, dir * size * 0.2];
    b.tri([x, y, 0], [x + dir * size * 0.5, y + size * 0.25, 0.025], tip, LEAF, [0.8, 1, 1]);
    b.tri([x, y, 0], tip, [x + dir * size * 0.5, y + size * 0.25, -0.025], LEAF, [0.8, 1, 1]);
  }
}

/** A ring of petals around (cx, cy, cz): `count` petals, each a kite from the centre out to `length`, rising by `lift`. */
function petals(b: Builder, c: number[], count: number, length: number, width: number, lift: number, col: Rgb, spin = 0): void {
  for (let i = 0; i < count; i++) {
    const a = spin + (i / count) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const mid = [c[0] + dx * length * 0.55 - dz * width, c[1] + lift * 0.4, c[2] + dz * length * 0.55 + dx * width];
    const mid2 = [c[0] + dx * length * 0.55 + dz * width, c[1] + lift * 0.4, c[2] + dz * length * 0.55 - dx * width];
    const tip = [c[0] + dx * length, c[1] + lift, c[2] + dz * length];
    b.quad(c, mid, tip, mid2, col, [0.85, 1, 1, 1]);
  }
}

/** A flat disc (a hexagon) at the heart of a flower. */
function disc(b: Builder, c: number[], r: number, col: Rgb): void {
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * Math.PI * 2;
    const a1 = ((i + 1) / 6) * Math.PI * 2;
    b.tri([c[0], c[1] + 0.006, c[2]], [c[0] + Math.cos(a0) * r, c[1], c[2] + Math.sin(a0) * r], [c[0] + Math.cos(a1) * r, c[1], c[2] + Math.sin(a1) * r], col);
  }
}

export function buildFlower(kind: FlowerKind): FlowerGeometry {
  const b = new Builder();
  const bend = kind === "poppy" ? 0.25 : kind === "lupin" ? 0.04 : 0.1;
  const h = FLOWER_KINDS.find((k) => k.kind === kind)!.height;
  stem(b, h, bend);
  const top = [bend * h, h, 0];
  switch (kind) {
    case "daisy":
      leaves(b, h, 0.09, bend);
      petals(b, top, 11, 0.075, 0.016, 0.012, [0.98, 0.98, 0.95]);
      disc(b, top, 0.026, [0.95, 0.78, 0.15]);
      break;
    case "buttercup":
      leaves(b, h, 0.07, bend);
      petals(b, top, 5, 0.06, 0.035, 0.035, [1, 0.82, 0.12]); // a shallow golden cup
      disc(b, top, 0.016, [0.9, 0.55, 0.08]);
      break;
    case "poppy":
      leaves(b, h, 0.1, bend);
      petals(b, top, 4, 0.085, 0.06, 0.06, [0.88, 0.14, 0.1], 0.4); // wide red petals in a bowl
      disc(b, [top[0], top[1] + 0.012, top[2]], 0.02, [0.15, 0.08, 0.1]);
      break;
    case "cornflower":
      leaves(b, h, 0.08, bend);
      petals(b, top, 8, 0.065, 0.012, 0.02, [0.3, 0.45, 0.92]);
      disc(b, top, 0.02, [0.35, 0.2, 0.6]);
      break;
    case "lupin": {
      leaves(b, h, 0.12, bend);
      // A tall spike of small flowers up the top third of the stem, spiralling, paler towards the tip.
      const n = 16;
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        const y = h * (0.66 + 0.34 * t);
        const r = 0.035 * (1 - 0.6 * t);
        const a = i * 2.4;
        const c = [bend * y * (y / h), y, 0];
        const col: Rgb = [0.55 + 0.3 * t, 0.3 + 0.25 * t, 0.85 - 0.05 * t];
        const p = [c[0] + Math.cos(a) * r, c[1] + 0.012, c[2] + Math.sin(a) * r];
        b.quad([c[0], c[1], c[2]], [p[0] - 0.012, p[1] - 0.012, p[2]], [p[0], p[1] + 0.03, p[2]], [p[0] + 0.012, p[1] - 0.012, p[2] + 0.01], col, [0.8, 1, 1, 1]);
        b.tri([c[0], c[1], c[2]], [c[0] + Math.cos(a + 1.6) * r, c[1] + 0.012, c[2] + Math.sin(a + 1.6) * r], [c[0], c[1] + 0.035, c[2]], col, [0.8, 1, 1]);
      }
      break;
    }
    case "clover": {
      leaves(b, h, 0.06, bend);
      // A small round head of pink florets: a low dome of triangles.
      const rings = 3;
      const pink: Rgb = [0.92, 0.5, 0.7];
      for (let r = 0; r < rings; r++) {
        const y0 = top[1] + r * 0.018;
        const y1 = top[1] + (r + 1) * 0.018;
        const r0 = 0.032 * Math.cos((r / rings) * 1.4);
        const r1 = 0.032 * Math.cos(((r + 1) / rings) * 1.4);
        for (let i = 0; i < 7; i++) {
          const a0 = (i / 7) * Math.PI * 2;
          const a1 = ((i + 1) / 7) * Math.PI * 2;
          b.quad([top[0] + Math.cos(a0) * r0, y0, Math.sin(a0) * r0], [top[0] + Math.cos(a1) * r0, y0, Math.sin(a1) * r0], [top[0] + Math.cos(a1) * r1, y1, Math.sin(a1) * r1], [top[0] + Math.cos(a0) * r1, y1, Math.sin(a0) * r1], pink, [0.8, 0.8, 1, 1]);
        }
      }
      break;
    }
  }
  return b.g;
}
