/**
 * Tuning panel (Tweakpane) for testing. Loaded on demand: always in dev builds, and in production only when the player ticks "Show
 * tuning panel" on the title screen. It shows what matters for the mode being played:
 *  - every mode: what is playing (each sound bed's level now), picture, mix sliders, frame rate;
 *  - the journey and the anxiety-only mode: drive Distress by hand, intensity, peak, summon a guide, skip to the way out, readouts;
 *  - explore: a live map (the forest's edge, the footpaths, the glades, the player and the animals), where the player is (distance
 *    from the start and to the meadow, path, glade), the animals, the things to find (gold squares, hollow once read), and buttons
 *    to bring an animal, jump to the next thing to find, the edge or a path, or go back.
 */
import { Pane, type FolderApi } from "tweakpane";
import type { IntensityName } from "../state/intensity";
import type { ExploreMap } from "../world/exploreMap";
import type { Find } from "../world/finds";

export type PanelMode = "journey" | "anxiety" | "explore";

export interface DevParams {
  mode: PanelMode;
  /** When true, Distress is held at `distress` instead of following the model. */
  override: boolean;
  distress: number;
  intensity: IntensityName;
  peakDistress: number;
  /** Screen brightness multiplier (also a future accessibility setting). */
  brightness: number;
  /** Master mix multipliers, to set levels by ear (start at tuning `audio.mixDefaults`). */
  mix: { master: number; whispers: number; echo: number; drone: number; strings: number; pad: number; wind: number; night: number; heartbeat: number; rhymes: number; creaks: number };
  readout: { distress: number; light: number; voices: number; stamina: number; guides: string; phase: string; harmony: number; spread: number; next: string; beacon: number; bpm: number; voiceFiles: number; ambFiles: number; animals: number; fps: number; quality: number; sound: string };
  explore: { seed: number; fromStart: number; toMeadow: number; path: number; glade: string; animals: string; nextAnimal: number; finds: string; last: string };
}

export interface ExploreView {
  map: ExploreMap;
  /** Where the player and the animals are now. */
  where: () => { x: number; z: number; yaw: number; animals: Array<{ x: number; z: number; kind: string }> };
  summonAnimal: () => string | null;
  jumpToEdge: () => void;
  jumpToPath: () => void;
  /** The things to find, and which have been read. */
  finds: readonly Find[];
  found: () => ReadonlySet<string>;
  /** Go to the nearest one not read yet; returns what it is. */
  jumpToFind: () => string;
  /** Stand by the brook, looking back at its spring (false if this forest has no brook). */
  jumpToSpring: () => boolean;
  backToStart: () => void;
}

const fmtM = (v: number) => (Number.isFinite(v) ? `${v.toFixed(0)} m` : "far");

export function createDevPanel(
  params: DevParams,
  onIntensity: (name: IntensityName) => void,
  actions: { summonNextGuide: () => void; skipToTheWayOut: () => void },
  explore: ExploreView | null = null,
): () => void {
  // Bottom-right, so it never covers the Pause (top left) or Eject (top right) buttons.
  const container = document.createElement("div");
  container.style.cssText = "position:fixed;right:8px;bottom:8px;width:280px;max-height:calc(100vh - 70px);overflow-y:auto;z-index:5;";
  document.body.appendChild(container);
  // Start collapsed on small screens so it never covers the experience or its buttons.
  const pane = new Pane({ title: `Tuning panel: ${params.mode}`, container, expanded: window.innerWidth >= 900 });
  const isExplore = params.mode === "explore";
  const timers: number[] = [];

  if (isExplore && explore) buildExplore(pane, params, explore, timers);
  else buildJourney(pane, params, onIntensity, actions);

  pane.addBinding(params, "brightness", { min: 0.5, max: 2.5, step: 0.05 });

  const mixDefaults = { ...params.mix };
  const mixFolder = pane.addFolder({ title: "Mix (by ear)", expanded: false });
  const mixKeys = isExplore ? (["master", "wind"] as const) : (["master", "whispers", "echo", "drone", "strings", "pad", "wind", "night", "heartbeat", "rhymes", "creaks"] as const);
  for (const key of mixKeys) mixFolder.addBinding(params.mix, key, { min: 0, max: 2, step: 0.05 });
  if (isExplore) mixFolder.addBinding(params.mix, "pad", { min: 0, max: 2, step: 0.05, label: "music" }); // the pad slider also sets the music track
  mixFolder.addButton({ title: "Reset mix" }).on("click", () => {
    for (const key of Object.keys(params.mix) as Array<keyof typeof params.mix>) params.mix[key] = mixDefaults[key];
    mixFolder.refresh();
  });

  const r = pane.addFolder({ title: "Readout" });
  r.addBinding(params.readout, "phase", { readonly: true });
  r.addBinding(params.readout, "sound", { readonly: true, multiline: true, rows: 3, label: "playing now" });
  if (!isExplore) {
    r.addBinding(params.readout, "distress", { readonly: true, format: (v: number) => v.toFixed(1) });
    r.addBinding(params.readout, "light", { readonly: true, format: (v: number) => v.toFixed(1) });
    r.addBinding(params.readout, "voices", { readonly: true, format: (v: number) => v.toFixed(0) });
    r.addBinding(params.readout, "guides", { readonly: true });
    r.addBinding(params.readout, "next", { readonly: true, label: "next guide" });
    r.addBinding(params.readout, "beacon", { readonly: true, format: (v: number) => v.toFixed(2) });
    r.addBinding(params.readout, "bpm", { readonly: true, format: (v: number) => v.toFixed(0) });
    r.addBinding(params.readout, "harmony", { readonly: true, format: (v: number) => v.toFixed(2) });
    r.addBinding(params.readout, "spread", { readonly: true, format: (v: number) => v.toFixed(1) });
    r.addBinding(params.readout, "voiceFiles", { readonly: true, format: (v: number) => (v > 0 ? `${v} files` : "synthesised"), label: "voices from" });
  }
  r.addBinding(params.readout, "stamina", { readonly: true, format: (v: number) => v.toFixed(2) });
  r.addBinding(params.readout, "ambFiles", { readonly: true, format: (v: number) => (v > 0 ? `${v} files` : "synthesised"), label: "effects from" });
  r.addBinding(params.readout, "animals", { readonly: true, format: (v: number) => `${v} of 3 premade`, label: isExplore ? "animal models" : "guide models" });
  r.addBinding(params.readout, "fps", { readonly: true, format: (v: number) => v.toFixed(0) });
  r.addBinding(params.readout, "quality", { readonly: true, format: (v: number) => v.toFixed(0) });
  return () => {
    for (const t of timers) window.clearInterval(t);
    pane.dispose();
    container.remove();
  };
}

function buildJourney(pane: Pane, params: DevParams, onIntensity: (name: IntensityName) => void, actions: { summonNextGuide: () => void; skipToTheWayOut: () => void }): void {
  const f = pane.addFolder({ title: params.mode === "anxiety" ? "Only the anxiety" : "The journey" });
  f.addBinding(params, "override", { label: "hold Distress" });
  f.addBinding(params, "distress", { min: 0, max: 100, step: 1 });
  f.addBinding(params, "intensity", { options: { gentle: "gentle", standard: "standard", full: "full", custom: "custom" } }).on("change", (e) => onIntensity(e.value));
  f.addBinding(params, "peakDistress", { min: 50, max: 100, step: 1, label: "peak Distress" });
  if (params.mode !== "anxiety") {
    f.addButton({ title: "Summon the next guide" }).on("click", actions.summonNextGuide);
    f.addButton({ title: "Skip to the way out" }).on("click", actions.skipToTheWayOut);
  }
}

function buildExplore(pane: Pane, params: DevParams, view: ExploreView, timers: number[]): void {
  const f: FolderApi = pane.addFolder({ title: "Explore" });
  // The map: the whole forest, north up, redrawn twice a second.
  const canvas = document.createElement("canvas");
  canvas.width = 260;
  canvas.height = 260;
  canvas.style.cssText = "display:block;width:100%;background:#2b4a24;border-radius:4px;margin:4px 0;";
  canvas.setAttribute("aria-label", "Map of the forest");
  const holder = document.createElement("div");
  holder.style.padding = "0 4px";
  holder.appendChild(canvas);
  f.element.querySelector(".tp-fldv_c")?.prepend(holder);
  const draw = () => drawMap(canvas, view);
  draw();
  timers.push(window.setInterval(draw, 500));

  f.addBinding(params.explore, "seed", { readonly: true, format: (v: number) => v.toFixed(0) });
  f.addBinding(params.explore, "fromStart", { readonly: true, format: fmtM, label: "from the start" });
  f.addBinding(params.explore, "toMeadow", { readonly: true, format: (v: number) => (v <= 0 ? "in the meadow" : fmtM(v)), label: "to the meadow" });
  f.addBinding(params.explore, "path", { readonly: true, format: (v: number) => (v < 1.2 ? "on a path" : fmtM(v)), label: "nearest path" });
  f.addBinding(params.explore, "glade", { readonly: true });
  f.addBinding(params.explore, "animals", { readonly: true, multiline: true, rows: 2 });
  f.addBinding(params.explore, "nextAnimal", { readonly: true, format: (v: number) => `${v.toFixed(0)} s`, label: "next animal in" });
  f.addBinding(params.explore, "finds", { readonly: true, label: "things found" });
  f.addBinding(params.explore, "last", { readonly: true, label: "last action" });
  f.addButton({ title: "Bring an animal (ahead)" }).on("click", () => {
    const kind = view.summonAnimal();
    params.explore.last = kind ? `a ${kind === "support" ? "fox" : kind} is coming` : "all three are about";
  });
  f.addButton({ title: "Jump to the next thing to find" }).on("click", () => {
    params.explore.last = `at ${view.jumpToFind()}`;
  });
  f.addButton({ title: "Jump to the brook's spring" }).on("click", () => {
    params.explore.last = view.jumpToSpring() ? "by the spring" : "no brook in this forest";
  });
  f.addButton({ title: "Jump to the forest's edge (ahead)" }).on("click", () => {
    view.jumpToEdge();
    params.explore.last = "at the edge";
  });
  f.addButton({ title: "Jump to the nearest path" }).on("click", () => {
    view.jumpToPath();
    params.explore.last = "on a path";
  });
  f.addButton({ title: "Back to the start" }).on("click", () => {
    view.backToStart();
    params.explore.last = "at the start";
  });
}

function drawMap(canvas: HTMLCanvasElement, view: ExploreView): void {
  const c = canvas.getContext("2d");
  if (!c) return;
  const { map } = view;
  const W = canvas.width;
  const span = Math.max(...map.edge) + 60;
  const k = W / 2 / span;
  // World (x east, z north) to the canvas (north up).
  const px = (x: number) => W / 2 + x * k;
  const pz = (z: number) => W / 2 - z * k;
  c.fillStyle = "#8fbf5a"; // the meadow
  c.fillRect(0, 0, W, W);
  c.beginPath();
  map.edge.forEach((r, i) => {
    const a = (i / map.edge.length) * Math.PI * 2;
    const x = px(Math.sin(a) * r);
    const y = pz(Math.cos(a) * r);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  });
  c.closePath();
  c.fillStyle = "#24461f"; // the forest
  c.fill();
  c.fillStyle = "#6f9a45";
  for (const g of map.glades) {
    c.beginPath();
    c.arc(px(g.x), pz(g.z), Math.max(2, g.r * k), 0, Math.PI * 2);
    c.fill();
  }
  c.strokeStyle = "#c9a774";
  c.lineWidth = 1.5;
  for (const path of map.paths) {
    c.beginPath();
    path.forEach((p, i) => (i === 0 ? c.moveTo(px(p.x), pz(p.z)) : c.lineTo(px(p.x), pz(p.z))));
    c.stroke();
  }
  // The brook (blue) from its spring (a blue dot).
  if (map.stream) {
    c.strokeStyle = "#5fb3e6";
    c.lineWidth = 2;
    c.beginPath();
    map.stream.points.forEach((p, i) => (i === 0 ? c.moveTo(px(p.x), pz(p.z)) : c.lineTo(px(p.x), pz(p.z))));
    c.stroke();
    c.fillStyle = "#5fb3e6";
    c.beginPath();
    c.arc(px(map.stream.pool.x), pz(map.stream.pool.z), 4, 0, Math.PI * 2);
    c.fill();
  }
  // The things to find: gold squares, hollow once read.
  const found = view.found();
  c.strokeStyle = "#f0c860";
  c.fillStyle = "#f0c860";
  for (const f of view.finds) {
    const s = 5;
    if (found.has(f.text.id)) c.strokeRect(px(f.x) - s / 2, pz(f.z) - s / 2, s, s);
    else c.fillRect(px(f.x) - s / 2, pz(f.z) - s / 2, s, s);
  }
  const w = view.where();
  c.fillStyle = "#f2e9d0";
  for (const a of w.animals) {
    c.beginPath();
    c.arc(px(a.x), pz(a.z), 3, 0, Math.PI * 2);
    c.fill();
  }
  // The player: a small arrow in the direction they face.
  const x = px(w.x);
  const y = pz(w.z);
  const dx = Math.sin(w.yaw);
  const dy = -Math.cos(w.yaw);
  c.fillStyle = "#ffffff";
  c.strokeStyle = "#000000";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(x + dx * 8, y + dy * 8);
  c.lineTo(x - dx * 4 - dy * 4, y - dy * 4 + dx * 4);
  c.lineTo(x - dx * 4 + dy * 4, y - dy * 4 - dx * 4);
  c.closePath();
  c.fill();
  c.stroke();
  c.fillStyle = "#ffffff";
  c.font = "10px sans-serif";
  c.fillText("N", W / 2 - 3, 11);
  c.fillText(`${Math.round(span * 2)} m across`, 4, W - 5);
}
