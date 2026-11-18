/** Distant rolling terrain. Two closed rings share this geometry; colours bake in broad slopes and patches of vegetation. */
export interface HillShape {
  segments: number;
  bands: number;
  depth: number;
  shade: number;
  variation: number;
}

export function hillSurface(radius: number, height: number, phase: number, shape: HillShape) {
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const stride = shape.bands + 1;
  for (let i = 0; i <= shape.segments; i++) {
    // Reuse zero at the closing edge so geometry and colour meet exactly.
    const a = ((i % shape.segments) / shape.segments) * Math.PI * 2;
    const ridge = height * (0.65 + 0.2 * Math.sin(a * 3 + phase) + 0.12 * Math.sin(a * 7 + phase * 3) + 0.06 * Math.sin(a * 13 + phase * 5));
    for (let j = 0; j <= shape.bands; j++) {
      const t = j / shape.bands;
      const r = radius + (t - 0.5) * shape.depth;
      const profile = Math.sin(Math.PI * t);
      const y = ridge * profile * profile - 1;
      positions.push(Math.sin(a) * r, y, Math.cos(a) * r);
      const slope = Math.sin(Math.PI * 2 * t);
      const light = 1 - shape.shade * (0.5 + 0.5 * Math.cos(a - phase) * slope);
      const patch = shape.variation * Math.sin(a * 19 + t * 7 + phase) * Math.sin(a * 11 - t * 5);
      colors.push(...[light + patch, light + patch * 0.7, light - patch * 0.3].map((v) => Math.min(1, Math.max(0, v))), 1);
      if (i < shape.segments && j < shape.bands) {
        const o = i * stride + j;
        indices.push(o, o + stride, o + 1, o + 1, o + stride, o + stride + 1);
      }
    }
  }
  return { positions, colors, indices };
}
