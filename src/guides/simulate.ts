/**
 * Test-only harness: a bot player walks through the whole forest against the
 * real GuideDirector and StateModel (no Babylon). It exists so that "can the
 * way out actually be reached?" is something the tests answer, not something
 * we find out by playing. Not imported by the app.
 */
import { createRng } from "../audio/rng";
import { INTENSITY_PRESETS, type IntensitySettings } from "../state/intensity";
import { StateModel, type GuideId } from "../state/StateModel";
import tuning from "../state/tuning.json";
import { GuideDirector, GUIDE_ORDER } from "./GuideDirector";

export type BotStyle =
  /** Steers at the guides and holds forward the whole time, like someone who has never played a game. */
  | "steady"
  /** Follows for `on` seconds, then wanders off for `off` seconds, repeatedly. */
  | { on: number; off: number }
  /** Stands still and ignores them. */
  | "ignore";

export interface SimResult {
  unlockedAt: number | null;
  firstGuideAt: number | null;
  guideAt: Partial<Record<GuideId, number>>;
  /** Fraction of time (after all three arrived) spent following all three. */
  allThreeShare: number;
  finalHarmony: number;
  finalLight: number;
  timeline: Array<{ t: number; harmony: number; light: number; following: number; separation: number; distress: number }>;
}

export function simulate(style: BotStyle, opts: { seed?: number; maxSeconds?: number; intensity?: IntensitySettings; trace?: boolean } = {}): SimResult {
  const rng = createRng(opts.seed ?? 3);
  const intensity = opts.intensity ?? INTENSITY_PRESETS.standard;
  const state = new StateModel(intensity);
  const guides = new GuideDirector(tuning, intensity, rng);
  const pose = { x: 0, z: 0, yaw: 0 };
  const dt = 0.1;
  const walk = tuning.controls.walkSpeed;
  const turnRate = (tuning.controls.turnDegreesPerSecond * Math.PI) / 180;

  const result: SimResult = { unlockedAt: null, firstGuideAt: null, guideAt: {}, allThreeShare: 0, finalHarmony: 0, finalLight: 0, timeline: [] };
  let allThreeTime = 0;
  let afterAllTime = 0;
  let allArrivedAt: number | null = null;
  let prev = { x: 0, z: 0 };
  const max = opts.maxSeconds ?? 1800;

  for (let t = 0; t < max; t += dt) {
    // --- the bot decides where to go
    const visible = GUIDE_ORDER.map((id) => guides.guides[id]).filter((g) => g.visible && g.alpha > 0.3 && g.state !== "resting");
    let goalYaw = pose.yaw;
    let forward = 0;
    const wandering = typeof style === "object" && t % (style.on + style.off) >= style.on;
    if (style === "ignore") {
      forward = 0;
    } else if (wandering) {
      goalYaw = guides.pathHeading + Math.PI; // turns round and walks away from the guides
      forward = 1;
    } else if (visible.length > 0) {
      // Head for the nearest guide; if the others are close to it too, aim for the middle of the
      // group. Aim a few metres behind, along the way, and hold forward all the time.
      const dist = (g: { x: number; z: number }) => Math.hypot(g.x - pose.x, g.z - pose.z);
      // Until the last guide has come, go to the newest one: the next guide only arrives for someone
      // who follows the one before it, and a person sees the new light appear and walks to it.
      const newest = guides.allSummoned ? undefined : visible.find((g) => g === guides.guides[GUIDE_ORDER[guides.summonedCount - 1]]);
      // Once all three are here and spread apart, a player who understands keeps with each in turn (a guide still counts for a few
      // seconds after you leave it): the bot visits them one after another, five seconds each, nearest first.
      const spread = visible.length > 1 && Math.max(...visible.map((g) => Math.max(...visible.map((h) => Math.hypot(g.x - h.x, g.z - h.z))))) > 9;
      const weave = guides.allSummoned && spread ? visible[Math.floor(t / 5) % visible.length] : undefined;
      const nearest = newest ?? weave ?? visible.reduce((a, b) => (dist(a) <= dist(b) ? a : b));
      const group = newest || weave ? [nearest] : visible.filter((g) => Math.hypot(g.x - nearest.x, g.z - nearest.z) <= 14);
      const cx = group.reduce((s, g) => s + g.x, 0) / group.length - 4 * Math.sin(guides.pathHeading);
      const cz = group.reduce((s, g) => s + g.z, 0) / group.length - 4 * Math.cos(guides.pathHeading);
      goalYaw = Math.hypot(cx - pose.x, cz - pose.z) > 2.5 ? Math.atan2(cx - pose.x, cz - pose.z) : guides.pathHeading;
      forward = 1;
    } else {
      forward = 1; // nothing to follow yet: keeps walking, like a real player exploring
    }
    let dy = goalYaw - pose.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    pose.yaw += Math.max(-turnRate * dt, Math.min(turnRate * dt, dy));
    pose.x += Math.sin(pose.yaw) * walk * forward * dt;
    pose.z += Math.cos(pose.yaw) * walk * forward * dt;
    const velocity = { vx: (pose.x - prev.x) / dt, vz: (pose.z - prev.z) / dt };
    prev = { x: pose.x, z: pose.z };

    const following = guides.update(dt, t + (opts.intensity ? 0 : 0), state.distress, pose, velocity, state.harmony);
    state.guidesArrived = guides.summonedCount;
    state.update({ dt, moving: forward > 0, running: false, chases: 0, following });

    for (const id of GUIDE_ORDER) if (guides.guides[id].visible && !(id in result.guideAt)) result.guideAt[id] = t;
    if (result.firstGuideAt === null && guides.guides.rabbit.visible) result.firstGuideAt = t;
    if (allArrivedAt === null && guides.allSummoned) allArrivedAt = t;
    if (allArrivedAt !== null) {
      afterAllTime += dt;
      if (following.size === 3) allThreeTime += dt;
    }
    if (opts.trace && Math.round(t * 10) % 100 === 0) {
      result.timeline.push({ t: Math.round(t), harmony: +state.harmony.toFixed(2), light: +state.light.toFixed(0), following: following.size, separation: +guides.separation.toFixed(1), distress: +state.distress.toFixed(0) });
    }
    if (state.exitUnlocked) {
      result.unlockedAt = t;
      break;
    }
  }
  result.allThreeShare = afterAllTime > 0 ? allThreeTime / afterAllTime : 0;
  result.finalHarmony = state.harmony;
  result.finalLight = state.light;
  return result;
}
