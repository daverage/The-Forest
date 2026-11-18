/** One continuous bark surface from buried root tips to the top of the stem. */
export function treeSurface(height: number, radius: number, topRatio: number, roots: {
  count: number; length: number; radius: number; height: number; segments: number; buriedDepth: number;
}) {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  const levels = [-roots.buriedDepth, 0, roots.height * 0.3, roots.height, roots.height * 2, height * 0.5, height];
  const stride = roots.segments + 1;
  for (const [ring, y] of levels.entries()) {
    const taper = radius * (1 - (1 - topRatio) * Math.max(0, y) / height);
    const foot = Math.max(0, 1 - Math.max(0, y) / (roots.height * 2));
    const spread = foot * foot * (3 - 2 * foot);
    for (let j = 0; j <= roots.segments; j++) {
      const a = (j % roots.segments) / roots.segments * Math.PI * 2;
      // Rounded buttresses with unequal spacing; no separate cones or horizontal collar.
      const lobe = (0.5 + 0.5 * Math.cos(a * roots.count + 0.45 * Math.sin(a * 3))) ** Math.max(2, 2 * roots.length / roots.radius);
      const r = taper + (roots.count > 0 ? roots.length * (0.1 + 0.9 * lobe) * spread : 0);
      positions.push(Math.cos(a) * r, y - height / 2, -Math.sin(a) * r);
      // The roots share the stem's metres-per-repeat, rather than squeezing the entire map into 20 cm.
      uvs.push(j / roots.segments, y / height);
      if (ring < levels.length - 1 && j < roots.segments) {
        const o = ring * stride + j;
        indices.push(o, o + 1, o + stride, o + stride, o + 1, o + stride + 1);
      }
    }
  }
  const sideVertexCount = positions.length / 3;
  // A separate, flat-shaded cap keeps bare snags solid without bending the stem normals at its rim.
  positions.push(0, height / 2, 0);
  uvs.push(0.5, 0.5);
  for (let j = 0; j < roots.segments; j++) {
    const a = j / roots.segments * Math.PI * 2;
    positions.push(Math.cos(a) * radius * topRatio, height / 2, -Math.sin(a) * radius * topRatio);
    uvs.push(0.5 + Math.cos(a) * 0.5, 0.5 - Math.sin(a) * 0.5);
    indices.push(sideVertexCount, sideVertexCount + 1 + j, sideVertexCount + 1 + (j + 1) % roots.segments);
  }
  return { positions, uvs, indices, sideVertexCount };
}
