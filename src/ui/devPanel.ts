/**
 * Tuning panel (Tweakpane) for testing. Loaded on demand: always in dev
 * builds, and in production only when the player ticks "Show tuning panel" on
 * the title screen. Use it to drive Distress by hand and to decide what "peak" really is.
 */
import { Pane } from "tweakpane";
import type { IntensityName } from "../state/intensity";

export interface DevParams {
  /** When true, Distress is held at `distress` instead of following the model. */
  override: boolean;
  distress: number;
  intensity: IntensityName;
  peakDistress: number;
  /** Screen brightness multiplier (also a future accessibility setting). */
  brightness: number;
  readout: { distress: number; light: number; voices: number; stamina: number; guides: string; phase: string; harmony: number; spread: number; next: string; beacon: number; fps: number; quality: number };
}

export function createDevPanel(
  params: DevParams,
  onIntensity: (name: IntensityName) => void,
  actions: { summonNextGuide: () => void; skipToTheWayOut: () => void },
): void {
  // Bottom-right, so it never covers the Pause (top left) or Eject (top right) buttons.
  const container = document.createElement("div");
  container.style.cssText = "position:fixed;right:8px;bottom:8px;width:260px;z-index:5;";
  document.body.appendChild(container);
  // Start collapsed on small screens so it never covers the game or its buttons.
  const pane = new Pane({ title: "Tuning panel (for testing)", container, expanded: window.innerWidth >= 900 });
  pane.addBinding(params, "override", { label: "hold Distress" });
  pane.addBinding(params, "distress", { min: 0, max: 100, step: 1 });
  pane
    .addBinding(params, "intensity", { options: { gentle: "gentle", standard: "standard", full: "full" } })
    .on("change", (e) => onIntensity(e.value));
  pane.addBinding(params, "brightness", { min: 0.5, max: 2.5, step: 0.05 });
  pane.addBinding(params, "peakDistress", { min: 50, max: 100, step: 1, label: "peak Distress" });
  pane.addButton({ title: "Summon the next guide" }).on("click", actions.summonNextGuide);
  pane.addButton({ title: "Skip to the way out" }).on("click", actions.skipToTheWayOut);
  const r = pane.addFolder({ title: "Readout" });
  r.addBinding(params.readout, "distress", { readonly: true, format: (v: number) => v.toFixed(1) });
  r.addBinding(params.readout, "light", { readonly: true, format: (v: number) => v.toFixed(1) });
  r.addBinding(params.readout, "voices", { readonly: true, format: (v: number) => v.toFixed(0) });
  r.addBinding(params.readout, "stamina", { readonly: true, format: (v: number) => v.toFixed(2) });
  r.addBinding(params.readout, "guides", { readonly: true });
  r.addBinding(params.readout, "phase", { readonly: true });
  r.addBinding(params.readout, "next", { readonly: true, label: "next guide" });
  r.addBinding(params.readout, "beacon", { readonly: true, format: (v: number) => v.toFixed(2) });
  r.addBinding(params.readout, "harmony", { readonly: true, format: (v: number) => v.toFixed(2) });
  r.addBinding(params.readout, "spread", { readonly: true, format: (v: number) => v.toFixed(1) });
  r.addBinding(params.readout, "fps", { readonly: true, format: (v: number) => v.toFixed(0) });
  r.addBinding(params.readout, "quality", { readonly: true, format: (v: number) => v.toFixed(0) });
}
