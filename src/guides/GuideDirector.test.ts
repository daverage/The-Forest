import { describe, expect, it } from "vitest";
import { GuideDirector, GUIDE_ORDER } from "./GuideDirector";
import { createRng } from "../audio/rng";
import { INTENSITY_PRESETS } from "../state/intensity";
import tuning from "../state/tuning.json";
import type { Pose } from "./GuideBehaviour";

const player: Pose = { x: 0, z: 0, yaw: 0 };
const still = { vx: 0, vz: 0 };
const make = (preset = INTENSITY_PRESETS.standard, seed = 4) => new GuideDirector(tuning, preset, createRng(seed));

/** Drive a director with a player that stays `back` metres behind the anchor, walking at the anchor's pace. */
function followWell(d: GuideDirector, seconds: number, harmony: number, back = 5) {
  let both = 0;
  let all = 0;
  let n = 0;
  let p: Pose = { x: 0, z: 0, yaw: d.pathHeading };
  for (let t = 0; t < seconds; t += 0.1) {
    const h = d.pathHeading;
    p = { x: d.anchor.x - back * Math.sin(h), z: d.anchor.z - back * Math.cos(h), yaw: h };
    const v = { vx: Math.sin(h) * 1.5, vz: Math.cos(h) * 1.5 };
    const f = d.update(0.1, 1000 + t, 10, p, v, harmony);
    if (t > seconds / 2) {
      n++;
      if (f.size >= 2) both++;
      if (f.size === 3) all++;
    }
  }
  return { both: both / n, all: all / n };
}

describe("guide arrival", () => {
  it("standing near the first guide earns nothing: it takes walking after it", () => {
    const d = make();
    d.summonNext(player);
    for (let t = 0; t < 300; t += 0.1) {
      d.update(0.1, 1000 + t, 10, { x: 0, z: -4, yaw: 0 }, still, 0.3); // right behind the fox, not moving
    }
    expect(d.summonedCount).toBe(1);
    expect(d.followProgress).toBeLessThan(1);
  });

  it("the second guide never comes to a player who turns their back and stays put", () => {
    const d = make();
    d.summonNext(player); // the fox appears ahead of the player
    for (let t = 0; t < 600; t += 0.1) {
      d.update(0.1, 1000 + t, 70, { x: 0, z: 0, yaw: Math.PI }, still, 0);
    }
    expect(d.summonedCount).toBe(1);
  });

  it("a lapse drains the count: following for a while then turning away never adds up to the next guide", () => {
    const d = make();
    d.summonNext(player);
    const need = tuning.guides.intro.secondAfterFollowSeconds;
    let clock = 0;
    for (let cycle = 0; cycle < 12; cycle++) {
      // Follow for most of what is needed, then turn away for long enough to drain it all.
      let p: Pose = player;
      for (let t = 0; t < need * 0.6; t += 0.1) {
        const h = d.pathHeading;
        p = { x: d.anchor.x - 5 * Math.sin(h), z: d.anchor.z - 5 * Math.cos(h), yaw: h };
        d.update(0.1, 1000 + (clock += 0.1), 10, p, { vx: Math.sin(h) * 1.5, vz: Math.cos(h) * 1.5 }, 0.3);
      }
      const before = d.followProgress;
      if (cycle === 0) expect(before).toBeGreaterThan(0);
      // Walks back the way they came, out of reach.
      const h = d.pathHeading;
      for (let t = 0; t < need * 0.8; t += 0.1) {
        p = { x: p.x - 1.5 * 0.1 * Math.sin(h), z: p.z - 1.5 * 0.1 * Math.cos(h), yaw: h + Math.PI };
        d.update(0.1, 1000 + (clock += 0.1), 10, p, { vx: -1.5 * Math.sin(h), vz: -1.5 * Math.cos(h) }, 0.3);
      }
      expect(d.followProgress).toBeLessThanOrEqual(before / 2);
    }
    expect(d.summonedCount).toBe(1);
  });

  it("following only the first guide does not bring the third: it takes following the second", () => {
    const d = make();
    d.summonNext(player);
    d.summonNext(player); // the second is here...
    // ...but the player only ever stays with the first.
    d.followProgress = 0;
    let before = d.followProgress;
    for (let t = 0; t < 120; t += 0.1) {
      const h = d.pathHeading;
      const p = { x: d.anchor.x - 5 * Math.sin(h), z: d.anchor.z - 5 * Math.cos(h), yaw: h };
      const f = d.update(0.1, 1000 + t, 10, p, { vx: Math.sin(h) * 1.5, vz: Math.cos(h) * 1.5 }, 0.5);
      if (!f.has("rabbit")) {
        // not following the latest: the count must not rise
        expect(d.followProgress).toBeLessThanOrEqual(before);
      }
      before = d.followProgress;
    }
  });

  it("the first guide (the fox, reaching out) comes once the dread has built (and not before 45 s), or at the hard limit", () => {
    const gentle = make(INTENSITY_PRESETS.gentle);
    gentle.update(0.5, INTENSITY_PRESETS.gentle.guideFirstAppearSeconds, tuning.guides.firstAppearMinDistress + 1, player, still, 0);
    expect(gentle.guides.support.visible).toBe(true);
    // Not before the dread has built, unless a hard limit is reached.
    const early = make(INTENSITY_PRESETS.gentle);
    early.update(0.5, INTENSITY_PRESETS.gentle.guideFirstAppearSeconds + 5, 10, player, still, 0);
    expect(early.guides.support.visible).toBe(false);
    early.update(0.5, tuning.guides.firstAppearMaxSeconds, 10, player, still, 0);
    expect(early.guides.support.visible).toBe(true);
    // High Distress alone is not enough before the minimum wait: there is time to feel it first.
    const stressed = make();
    stressed.update(0.5, 10, 95, player, still, 0);
    expect(stressed.guides.support.visible).toBe(false);
  });

  it("the next guide comes only after following for a while, never on a timer", () => {
    const d = make();
    d.summonNext(player);
    // Ten minutes of not following: nobody else arrives.
    for (let t = 0; t < 600; t += 0.5) d.update(0.5, 300 + t, 10, { x: 0, z: -200, yaw: 0 }, still, 0);
    expect(d.summonedCount).toBe(1);
  });

  it("arrives after 45 s of following, then the third after 60 s more", () => {
    const d = make();
    d.summonNext(player);
    const arrivals: number[] = [];
    let count = d.summonedCount;
    let p: Pose = player;
    for (let t = 0; t < 400; t += 0.1) {
      const h = d.pathHeading;
      p = { x: d.anchor.x - 5 * Math.sin(h), z: d.anchor.z - 5 * Math.cos(h), yaw: h };
      d.update(0.1, 1000 + t, 10, p, { vx: Math.sin(h) * 1.5, vz: Math.cos(h) * 1.5 }, 0.6);
      if (d.summonedCount !== count) {
        count = d.summonedCount;
        arrivals.push(t);
      }
    }
    expect(arrivals).toHaveLength(2);
    // Following only starts once the first guide has waited and the player is close, so allow some slack.
    expect(arrivals[0]).toBeGreaterThan(tuning.guides.intro.secondAfterFollowSeconds);
    expect(arrivals[0]).toBeLessThan(tuning.guides.intro.secondAfterFollowSeconds + 40);
    expect(arrivals[1] - arrivals[0]).toBeGreaterThanOrEqual(tuning.guides.intro.thirdAfterFollowSeconds - 1);
    expect(arrivals[1] - arrivals[0]).toBeLessThan(tuning.guides.intro.thirdAfterFollowSeconds + 16);
  });

  it("a newcomer appears beside the guides already there", () => {
    const d = make();
    d.summonNext(player);
    d.summonNext(player);
    const gap = Math.hypot(d.guides.rabbit.x - d.anchor.x, d.guides.rabbit.z - d.anchor.z);
    expect(gap).toBeGreaterThanOrEqual(tuning.guides.spawnNearAnchorMin - 1e-6);
    expect(gap).toBeLessThanOrEqual(tuning.guides.spawnNearAnchorMax + 1e-6);
  });
});

describe("leading: the guides guide", () => {
  it("stay about 5 m ahead of a player who holds forward the whole time, and are never overtaken", () => {
    const d = make();
    d.summonNext(player);
    // The player walks straight along the way at walking speed, never stopping.
    const pose: Pose = { x: 0, z: 0, yaw: d.pathHeading };
    const walk = tuning.controls.walkSpeed;
    let prev = { x: 0, z: 0 };
    let minAhead = Infinity;
    let followed = 0;
    let n = 0;
    for (let t = 0; t < 120; t += 0.1) {
      // Walk towards the guide until close, then keep walking along the way.
      const toward = Math.hypot(d.anchor.x - pose.x, d.anchor.z - pose.z) > 8 ? Math.atan2(d.anchor.x - pose.x, d.anchor.z - pose.z) : d.pathHeading;
      pose.yaw = toward;
      pose.x += Math.sin(pose.yaw) * walk * 0.1;
      pose.z += Math.cos(pose.yaw) * walk * 0.1;
      const v = { vx: (pose.x - prev.x) / 0.1, vz: (pose.z - prev.z) / 0.1 };
      prev = { x: pose.x, z: pose.z };
      const f = d.update(0.1, 1000 + t, 10, pose, v, 0.9);
      if (t > 40) {
        const ahead = (d.anchor.x - pose.x) * Math.sin(d.pathHeading) + (d.anchor.z - pose.z) * Math.cos(d.pathHeading);
        minAhead = Math.min(minAhead, ahead);
        n++;
        if (f.size > 0) followed++;
      }
    }
    expect(minAhead).toBeGreaterThan(1.5); // never overtaken
    expect(followed / n).toBeGreaterThan(0.9); // so holding forward is enough to follow
  });

  it("pauses while the player is far behind, and goes on once they catch up", () => {
    const d = make();
    d.summonNext(player);
    const far: Pose = { x: d.anchor.x - 14 * Math.sin(d.pathHeading), z: d.anchor.z - 14 * Math.cos(d.pathHeading), yaw: d.pathHeading };
    for (let t = 0; t < 12; t += 0.1) d.update(0.1, 1000 + t, 10, far, still, 0);
    const held = { ...d.anchor };
    for (let t = 0; t < 20; t += 0.1) d.update(0.1, 1012 + t, 10, far, still, 0);
    expect(Math.hypot(d.anchor.x - held.x, d.anchor.z - held.z)).toBeLessThan(0.05);
    // The player walks up to within a few metres: the guides move off again.
    const near: Pose = { x: d.anchor.x - 4 * Math.sin(d.pathHeading), z: d.anchor.z - 4 * Math.cos(d.pathHeading), yaw: d.pathHeading };
    for (let t = 0; t < 6; t += 0.1) d.update(0.1, 1032 + t, 10, near, { vx: Math.sin(d.pathHeading) * 1.8, vz: Math.cos(d.pathHeading) * 1.8 }, 0);
    expect(Math.hypot(d.anchor.x - held.x, d.anchor.z - held.z)).toBeGreaterThan(2);
  });
});

describe("harmony: the guides close ranks as the player gets in step", () => {
  const twoGuides = () => {
    const d = make();
    d.summonNext(player);
    d.summonNext(player);
    return d;
  };
  const spreadAt = (harmony: number) => {
    const d = twoGuides();
    followWell(d, 60, harmony);
    return Math.hypot(d.guides.support.x - d.guides.rabbit.x, d.guides.support.z - d.guides.rabbit.z);
  };

  it("at no harmony the guides are well apart, at full harmony they walk together", () => {
    expect(spreadAt(0)).toBeGreaterThan(12);
    expect(spreadAt(0.5)).toBeLessThan(spreadAt(0));
    expect(spreadAt(1)).toBeLessThan(10); // close, but never merged into one
    expect(spreadAt(1)).toBeGreaterThan(3);
  });

  it("following two at once is hard at first and gets easier as harmony grows", () => {
    const share = (h: number) => {
      const d = twoGuides();
      return followWell(d, 120, h).both;
    };
    const low = share(0.05);
    const mid = share(0.5);
    const high = share(0.95);
    expect(low).toBeLessThan(0.15);
    expect(mid).toBeGreaterThan(low + 0.2);
    expect(high).toBeGreaterThan(0.85);
  });

  it("following all three is harder than two, and also gets easy at high harmony", () => {
    const three = () => {
      const d = make();
      d.summonNext(player);
      d.summonNext(player);
      d.summonNext(player);
      return d;
    };
    expect(followWell(three(), 120, 0.1).all).toBeLessThan(0.2);
    expect(followWell(three(), 120, 0.95).all).toBeGreaterThan(0.85);
  });
});

describe("losing and regaining guides", () => {
  it("guides don't vanish just because the player wanders off; they wait", () => {
    const d = make();
    d.summonNext(player);
    const near = () => ({ x: d.anchor.x - 5 * Math.sin(d.pathHeading), z: d.anchor.z - 5 * Math.cos(d.pathHeading), yaw: d.pathHeading });
    for (let t = 0; t < 10; t += 0.1) d.update(0.1, 1000 + t, 10, near(), still, 0);
    const wandered: Pose = { x: d.anchor.x + 80, z: d.anchor.z, yaw: 0 }; // 80 m away: far, but not lost
    for (let t = 0; t < 60; t += 0.1) d.update(0.1, 1010 + t, 10, wandered, still, 0);
    expect(d.guides.support.visible).toBe(true);
    expect(d.guides.support.alpha).toBe(1);
  });

  it("only a player who is very far from every guide for a long time loses them, and they return near the player 6–12 s later", () => {
    const d = make();
    d.summonNext(player);
    const near = () => ({ x: d.anchor.x - 5 * Math.sin(d.pathHeading), z: d.anchor.z - 5 * Math.cos(d.pathHeading), yaw: d.pathHeading });
    for (let t = 0; t < 10; t += 0.1) d.update(0.1, 1000 + t, 10, near(), still, 0);
    const away: Pose = { x: d.anchor.x + 400, z: d.anchor.z, yaw: 0 };
    let t = 0;
    while (d.guides.support.state !== "hidden" && t < 60) {
      d.update(0.1, 1010 + t, 10, away, still, 0);
      t += 0.1;
    }
    expect(d.guides.support.state).toBe("hidden");
    expect(t).toBeGreaterThan(20); // loseSeconds
    let back = 0;
    while (!d.guides.support.visible && back < 60) {
      d.update(0.1, 1100 + back, 10, away, still, 0);
      back += 0.1;
    }
    expect(back).toBeGreaterThanOrEqual(5.9);
    expect(back).toBeLessThanOrEqual(13);
    // It comes back near the player, ahead of them.
    expect(Math.hypot(d.guides.support.x - away.x, d.guides.support.z - away.z)).toBeLessThan(20);
  });

  it("in the meadow the guides stop where they are and rest nearby, without jumping", () => {
    const d = make();
    d.summonNext(player);
    d.summonNext(player);
    d.summonNext(player);
    const p: Pose = { x: 0, z: 0, yaw: 0 };
    const near = () => ({ x: d.anchor.x - 5 * Math.sin(d.pathHeading), z: d.anchor.z - 5 * Math.cos(d.pathHeading), yaw: d.pathHeading });
    for (let t = 0; t < 40; t += 0.1) d.update(0.1, 1000 + t, 10, near(), { vx: 0, vz: 1.5 }, 0.9);
    const meadow = near();
    const before = GUIDE_ORDER.map((id) => ({ x: d.guides[id].x, z: d.guides[id].z }));
    d.restAll(meadow);
    let biggestStep = 0;
    let last = before;
    for (let t = 0; t < 60; t += 0.1) {
      d.update(0.1, 1040 + t, 5, meadow, still, 1);
      GUIDE_ORDER.forEach((id, i) => {
        biggestStep = Math.max(biggestStep, Math.hypot(d.guides[id].x - last[i].x, d.guides[id].z - last[i].z));
      });
      last = GUIDE_ORDER.map((id) => ({ x: d.guides[id].x, z: d.guides[id].z }));
    }
    expect(biggestStep).toBeLessThan(0.3); // nobody pops from one place to another
    void p;
    for (const id of GUIDE_ORDER) {
      const g = d.guides[id];
      expect(g.state).toBe("resting");
      expect(g.alpha).toBe(1);
      expect(Math.hypot(g.x - meadow.x, g.z - meadow.z)).toBeLessThanOrEqual(tuning.guides.restRadiusMax + 0.5);
    }
  });

describe("assisted follow", () => {
  it("counts a guide as followed from further away when it is on, and only from closer when it is off", () => {
    const radius = tuning.guides.followRadiusMax;
    const trial = (assisted: boolean) => {
      const d = make();
      d.setAssisted(assisted);
      d.summonNext(player);
      let followed = 0;
      for (let t = 0; t < 40; t += 0.1) {
        const h = d.pathHeading;
        // Stand `radius * 0.85` metres behind the fox: inside the assisted radius, outside the unassisted one.
        const f = d.update(0.1, 1000 + t, 10, { x: d.guides.support.x - radius * 0.85 * Math.sin(h), z: d.guides.support.z - radius * 0.85 * Math.cos(h), yaw: h }, { vx: Math.sin(h), vz: Math.cos(h) }, 0.3);
        if (f.has("support")) followed++;
      }
      return followed;
    };
    expect(trial(true)).toBeGreaterThan(trial(false));
  });
});
});

describe("auto-ease", () => {
  it("brings the first guide in if none has come, then keeps the newest close by", () => {
    const d = make();
    d.easeNow(player);
    expect(d.summonedCount).toBe(1);
    const fox = d.guides[GUIDE_ORDER[0]];
    d.easeNow(player);
    const dist = Math.hypot(fox.x - player.x, fox.z - player.z);
    expect(dist).toBeGreaterThanOrEqual(tuning.guides.autoEase.distanceMin - 0.01);
    expect(dist).toBeLessThanOrEqual(tuning.guides.autoEase.distanceMax + 0.01);
    expect(fox.alpha).toBe(0); // it fades in; it never pops or rushes at the player
    expect(d.summonedCount).toBe(1); // easing never brings a second guide
  });
});

describe("play in the meadow", () => {
  it("the animals move about, keep clear of the player, and stay near", () => {
    const d = make();
    const me: Pose = { x: 0, z: 0, yaw: 0 };
    d.restAll(me);
    for (let t = 0; t < 20; t += 0.1) d.update(0.1, 2000 + t, 5, me, still, 1); // they settle first
    const start = GUIDE_ORDER.map((id) => ({ x: d.guides[id].x, z: d.guides[id].z }));
    d.setPlaying(true);
    let closest = Infinity;
    let farthest = 0;
    let moved = 0;
    for (let t = 0; t < 90; t += 0.1) {
      d.update(0.1, 2020 + t, 5, me, still, 1);
      for (const id of GUIDE_ORDER) {
        const dist = Math.hypot(d.guides[id].x - me.x, d.guides[id].z - me.z);
        if (t > 5) closest = Math.min(closest, dist);
        farthest = Math.max(farthest, dist);
      }
    }
    GUIDE_ORDER.forEach((id, i) => (moved += Math.hypot(d.guides[id].x - start[i].x, d.guides[id].z - start[i].z)));
    expect(moved).toBeGreaterThan(5);
    expect(closest).toBeGreaterThanOrEqual(2.39); // never crowding the player (they are pushed back inside 3 m)
    expect(farthest).toBeLessThan(40);
  });
  it("stops playing when told to", () => {
    const d = make();
    d.restAll(player);
    d.setPlaying(true);
    d.update(0.1, 3000, 5, player, still, 1);
    d.setPlaying(false);
    expect(GUIDE_ORDER.every((id) => d.guides[id].playGoal === null)).toBe(true);
  });
});

describe("a winding way", () => {
  it("the way bends as the group walks on, never faster than a player can follow", () => {
    const d = make();
    d.summonNext(player);
    let p: Pose = { x: 0, z: 0, yaw: d.pathHeading };
    const start = d.pathHeading;
    let prev = start;
    let swing = 0;
    let fastest = 0;
    for (let t = 0; t < 200; t += 0.1) {
      const h = d.pathHeading;
      p = { x: d.anchor.x - 5 * Math.sin(h), z: d.anchor.z - 5 * Math.cos(h), yaw: h };
      d.update(0.1, 1000 + t, 30, p, { vx: Math.sin(h) * 1.7, vz: Math.cos(h) * 1.7 }, 0.2);
      fastest = Math.max(fastest, Math.abs(d.pathHeading - prev) / 0.1);
      swing = Math.max(swing, Math.abs(d.pathHeading - start));
      prev = d.pathHeading;
    }
    expect(swing).toBeGreaterThan(0.35); // at least about 20 degrees off its first heading
    expect(fastest).toBeLessThanOrEqual(GuideDirector.maxTurnRate(tuning) + 1e-6);
  });
  it("holds its heading once told to stop winding", () => {
    const d = make();
    d.summonNext(player);
    d.setWinding(false);
    const h0 = d.pathHeading;
    for (let t = 0; t < 60; t += 0.1) d.update(0.1, 1000 + t, 30, { x: d.anchor.x - 5 * Math.sin(d.pathHeading), z: d.anchor.z - 5 * Math.cos(d.pathHeading), yaw: d.pathHeading }, { vx: 1.7 * Math.sin(d.pathHeading), vz: 1.7 * Math.cos(d.pathHeading) }, 0.2);
    expect(d.pathHeading).toBe(h0);
  });
});

describe("personal space and no merging", () => {
  it("the player cannot stand on a guide and lose it: it steps away", () => {
    const d = make();
    d.summonNext(player);
    for (let t = 0; t < 60; t += 0.1) d.update(0.1, 1000 + t, 30, { x: d.anchor.x - 5 * Math.sin(d.pathHeading), z: d.anchor.z - 5 * Math.cos(d.pathHeading), yaw: d.pathHeading }, still, 0.2);
    const fox = d.guides.support;
    let closest = Infinity;
    // The player walks straight at the fox, over and over.
    let me: Pose = { x: fox.x - 8, z: fox.z - 8, yaw: Math.atan2(8, 8) };
    for (let t = 0; t < 40; t += 0.1) {
      const toX = fox.x - me.x;
      const toZ = fox.z - me.z;
      const len = Math.hypot(toX, toZ) || 1;
      me = { x: me.x + (toX / len) * 0.18, z: me.z + (toZ / len) * 0.18, yaw: Math.atan2(toX, toZ) };
      d.update(0.1, 1100 + t, 30, me, { vx: 1.8 * (toX / len), vz: 1.8 * (toZ / len) }, 0.2);
      closest = Math.min(closest, Math.hypot(fox.x - me.x, fox.z - me.z));
    }
    expect(closest).toBeGreaterThan(tuning.guides.personalSpace - 0.6);
  });

  it("even in full step the guides never merge into one another or a perfect line", () => {
    const d = make();
    for (let i = 0; i < 3; i++) d.summonNext(player);
    let closest = Infinity;
    const spans: number[] = [];
    for (let t = 0; t < 120; t += 0.1) {
      const h = d.pathHeading;
      const p = { x: d.anchor.x - 5 * Math.sin(h), z: d.anchor.z - 5 * Math.cos(h), yaw: h };
      d.update(0.1, 1000 + t, 30, p, { vx: Math.sin(h) * 1.7, vz: Math.cos(h) * 1.7 }, 1);
      if (t < 20) continue;
      const g = GUIDE_ORDER.map((id) => d.guides[id]);
      for (let i = 0; i < 3; i++) for (let j = i + 1; j < 3; j++) closest = Math.min(closest, Math.hypot(g[i].x - g[j].x, g[i].z - g[j].z));
      // Sideways spread across the way: if they were in a line along it, this would stay near zero.
      const rx = Math.cos(h);
      const rz = -Math.sin(h);
      const lat = g.map((q) => (q.x - d.anchor.x) * rx + (q.z - d.anchor.z) * rz);
      spans.push(Math.max(...lat) - Math.min(...lat));
    }
    expect(closest).toBeGreaterThan(2.2);
    expect(Math.max(...spans) - Math.min(...spans)).toBeGreaterThan(1); // the spacing keeps changing
  });
});

describe("the anxiety-only mode", () => {
  it("with guides switched off none ever comes, however long it goes on", () => {
    const d = make();
    d.setEnabled(false);
    for (let t = 0; t < 600; t += 0.5) d.update(0.5, 10 + t, 100, player, still, 0);
    expect(d.summonedCount).toBe(0);
    expect(GUIDE_ORDER.every((id) => !d.guides[id].visible)).toBe(true);
  });
});
