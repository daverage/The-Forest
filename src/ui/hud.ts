/**
 * Pause and Eject (GDD: Responsible design → Get-outs during play).
 * Eject is an always-visible button with a word label, never asks "are you
 * sure", and has no keyboard shortcut. Esc and losing focus open Pause.
 * The aftercare screen here is a placeholder: the full one (meadow, breathing,
 * messages, country help) is milestone 5.
 */
import helplines from "./helplines.json";

export interface HudHandlers {
  onPause: () => void;
  onResume: () => void;
  onEject: () => void;
}

export interface Hud {
  /** Open the pause menu (idempotent). */
  pause: () => void;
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

  return { pause };
}

/** Placeholder aftercare: calm screen plus help (GB until country detection lands). */
function showAftercare(root: HTMLElement): void {
  const gb = helplines.countries.GB;
  const items = gb.talkNow
    .map((h) => ("phone" in h ? `${h.name}: <strong>${h.phone}</strong>` : `${h.name}: text <strong>${(h as { text: string }).text}</strong>`))
    .map((x) => `<li>${x}</li>`)
    .join("");
  const screen = document.createElement("section");
  screen.className = "aftercare";
  screen.innerHTML = `
    <div class="panel">
      <h2>You're safe. Take a moment.</h2>
      <p>What you just felt is a small taste of what some people live with every day.
         If it felt familiar, you're not alone, and help works.</p>
      <p>Showing help for: ${gb.name}. If life is at risk, call <strong>${gb.emergency}</strong>.</p>
      <ul>${items}</ul>
      <p>Elsewhere: <a href="${helplines.fallback.url}" target="_blank" rel="noopener">${helplines.fallback.name}</a>.</p>
      <p class="small">Placeholder aftercare screen. The full one comes later.</p>
    </div>`;
  root.appendChild(screen);
}
