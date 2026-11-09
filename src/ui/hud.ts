/**
 * Pause and Eject (GDD: Responsible design → Get-outs during play).
 * Eject is an always-visible button with a word label, never asks "are you
 * sure", and has no keyboard shortcut. Esc and losing focus open Pause.
 * Eject and finishing both go to the aftercare screen (ui/aftercare.ts).
 */
import { showAftercare } from "./aftercare";

export interface HudHandlers {
  onPause: () => void;
  onResume: () => void;
  onEject: () => void;
  /** The player chose to finish in the meadow. */
  onFinish: () => void;
}

export interface Hud {
  /** Open the pause menu (idempotent). */
  pause: () => void;
  /** Offer a calm "finish" button (shown in the meadow, never earlier). */
  showFinish: () => void;
}

export function createHud(root: HTMLElement, handlers: HudHandlers): Hud {
  const bar = document.createElement("div");
  bar.className = "hud";
  bar.innerHTML = `
    <button type="button" id="pause-btn" class="hud-pause">Pause</button>
    <button type="button" id="eject-btn" class="hud-eject">Eject</button>`;
  root.appendChild(bar);

  const menu = document.createElement("section");
  menu.className = "panel pause-menu";
  menu.hidden = true;
  menu.setAttribute("aria-labelledby", "pause-title");
  menu.innerHTML = `
    <h2 id="pause-title">Paused</h2>
    <p>Take as long as you like.</p>
    <div class="actions">
      <button type="button" id="resume-btn">Resume</button>
      <button type="button" id="menu-eject-btn">Eject to a calm place</button>
    </div>`;
  root.appendChild(menu);

  let paused = false;
  const pause = () => {
    if (paused) return;
    paused = true;
    menu.hidden = false;
    handlers.onPause();
    menu.querySelector<HTMLButtonElement>("#resume-btn")!.focus();
  };
  const resume = () => {
    if (!paused) return;
    paused = false;
    menu.hidden = true;
    handlers.onResume();
  };
  const eject = () => {
    paused = false;
    menu.hidden = true;
    bar.remove();
    handlers.onEject();
    showAftercare(root);
  };

  bar.querySelector("#pause-btn")!.addEventListener("click", pause);
  bar.querySelector("#eject-btn")!.addEventListener("click", eject);
  menu.querySelector("#resume-btn")!.addEventListener("click", resume);
  menu.querySelector("#menu-eject-btn")!.addEventListener("click", eject);

  // Esc opens Pause (not Eject); so does leaving the tab.
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") (paused ? resume : pause)();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });

  // Finishing is always the player's choice: a quiet button that appears in the meadow.
  const finish = document.createElement("button");
  finish.type = "button";
  finish.className = "hud-finish";
  finish.textContent = "I'm ready to finish";
  finish.hidden = true;
  finish.addEventListener("click", () => {
    finish.hidden = true;
    bar.remove();
    handlers.onFinish();
    showAftercare(root);
  });
  bar.appendChild(finish);

  return { pause, showFinish: () => (finish.hidden = false) };
}
