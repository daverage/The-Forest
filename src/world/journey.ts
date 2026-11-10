/** Exit/restore transitions shared by the page. They do not depend on the exit hold timer surviving another update. */
import { StateModel } from "../state/StateModel";
import { GuideDirector, GUIDE_ORDER } from "../guides/GuideDirector";
import type { Pose } from "../guides/GuideBehaviour";
import type { Progress } from "../ui/save";
import type { EdgeLine } from "./edge";

export function enterEdge(state: StateModel, guides: GuideDirector, pose: Pose): EdgeLine {
  state.light = 100;
  state.lightLocked = true;
  state.settleTarget = state.tuning.edge.distressAtEdge;
  guides.setWinding(false);
  return { ox: pose.x, oz: pose.z, heading: guides.pathHeading };
}

/** Saves store phases, not exact positions: rebuild a safe place at the start of that phase. */
export function restoreJourney(saved: Progress, state: StateModel, guides: GuideDirector, pose: Pose): { phase: Progress["phase"]; edge: EdgeLine | null } {
  state.light = saved.light;
  state.harmony = saved.harmony;
  for (let i = 0; i < saved.guides; i++) {
    state.everFollowed.add(GUIDE_ORDER[i]);
    guides.summonNext(pose);
  }
  if (saved.phase === "forest") return { phase: "forest", edge: null };
  const edge = enterEdge(state, guides, pose);
  // A saved safe phase stays calm immediately, including the first frame.
  state.distress = state.tuning.edge.distressAtEdge;
  if (saved.phase === "field") {
    edge.ox -= Math.sin(edge.heading) * state.tuning.edge.fieldStart;
    edge.oz -= Math.cos(edge.heading) * state.tuning.edge.fieldStart;
    state.distress = state.tuning.edge.distressInField;
    state.settleTarget = state.distress;
    guides.restAll(pose);
  }
  return { phase: saved.phase, edge };
}
