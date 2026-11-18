/** A deterministic rank lets lower quality keep a stable subset as tiles stream in. */
export function plantRank(x: number, z: number): number {
  const value = x * 0.1031 + z * 0.11369;
  return value - Math.floor(value);
}

export interface PlantBudget {
  density: number;
  distance: number;
  fade: number;
  band: number;
  x: number;
  z: number;
}

export function withinPlantBudget(p: { x: number; z: number }, budget: PlantBudget): boolean {
  return plantRank(p.x, p.z) <= budget.density + budget.band && Math.hypot(p.x - budget.x, p.z - budget.z) <= budget.distance;
}

/** Low-frequency variation, shared across tile boundaries so the meadow grows in patches. */
export function meadowPatch(x: number, z: number, scale: number): number {
  return 0.5 + 0.25 * Math.sin(x / scale + Math.sin(z / (scale * 1.7))) + 0.25 * Math.cos(z / scale - x / (scale * 2.3));
}
