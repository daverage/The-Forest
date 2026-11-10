import { it, expect } from "vitest";
import { StateModel } from "../state/StateModel";
import { INTENSITY_PRESETS } from "../state/intensity";
import { GuideDirector } from "../guides/GuideDirector";
import { enterEdge, restoreJourney } from "./journey";
import { along, inField } from "./edge";
import tuning from "../state/tuning.json";
const pose = { x: 14, z: 21, yaw: 0.5 };
const setup = () => ({ state: new StateModel(INTENSITY_PRESETS.standard), guides: new GuideDirector(tuning, INTENSITY_PRESETS.standard, () => 0.5) });
it("a deliberate skip remains an edge at high distress after a state update", () => {
  const { state, guides } = setup();
  state.distress = 95;
  const edge = enterEdge(state, guides, pose);
  state.update({ dt: 0.1, moving: true, running: false, following: new Set(), chases: 0 });
  expect(edge).toEqual({ ox: pose.x, oz: pose.z, heading: guides.pathHeading });
  expect(state.lightLocked).toBe(true);
  expect(state.settleTarget).toBe(tuning.edge.distressAtEdge);
});
it.each(["forest", "edge", "field"] as const)("restores the %s phase", phase => {
  const { state, guides } = setup();
  const result = restoreJourney({ phase, guides: 3, light: 80, harmony: 0.8, intensity: "standard", savedAt: Date.now(), finished: false }, state, guides, pose);
  expect(result.phase).toBe(phase);
  expect(result.edge === null).toBe(phase === "forest");
  if (phase === "field") {
    expect(inField(along(result.edge!, pose.x, pose.z) + 1e-9, tuning)).toBe(true);
    expect(state.distress).toBe(tuning.edge.distressInField);
    expect(Object.values(guides.guides).every(g => g.state === "resting")).toBe(true);
  }
  if (phase !== "forest") expect(state.lightLocked).toBe(true);
});
