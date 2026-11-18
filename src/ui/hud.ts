import { mountScreen, focusHeading } from "./screen";
/**
 * Pause and Eject (GDD: Responsible design → Get-outs during play).
 * Eject is an always-visible button with a word label, never asks "are you
 * sure", and has no keyboard shortcut. Esc and losing focus open Pause.
 * Eject and finishing both go to the aftercare screen (ui/aftercare.ts).
 */
import { showAftercare, type AftercareOptions } from "./aftercare";
import type { CustomIntensity, IntensityName } from "../state/intensity";
import { buildCustomPanel } from "./customPanel";

export interface HudHandlers {
  onPause: () => void;
  onResume: () => void;
  onEject: () => void;
  /** The player chose to finish in the meadow. */
  onFinish: () => void;
  /** The pause menu's "Settings" button. The page shows the settings screen and calls the returned function to come back. */
  onSettings: () => void;
  /** The pause menu's intensity choice: takes effect within 2 seconds (GDD: Intensity settings). */
  onIntensity: (name: IntensityName) => void;
  /** Which intensity is current, to tick it when the menu opens. */
  currentIntensity: () => IntensityName;
  /** The player's own dials, and what to do when one is moved (same 2-second rule). */
  currentCustom: () => CustomIntensity;
  onCustom: (c: CustomIntensity) => void;
  /** "Go to the light": skip the forest and walk into the meadow. */
  onGoToLight: () => void;
  /** The player chose to stay a little longer in the meadow (the animals play). */
  onStay: () => void;
  /** Show "Go to the light" in Pause (off in the anxiety-only mode, where there is no light to go to). */
  lightButton?: boolean;
  /** Show the intensity choice in Pause (off in explore, which has nothing to make more or less intense). */
  intensityChoice?: boolean;
  /** What aftercare should offer (credits) once the experience ends. */
  aftercare: () => AftercareOptions;
}

export interface Hud {
  /** Open the pause menu (idempotent). */
  pause: () => void;
  eject: () => void;
  dispose: () => void;
  /** Bring the pause menu back (after the settings screen is closed). */
  showMenu: () => void;
  /** Offer a calm "finish" button (shown in the meadow, never earlier). */
  showFinish: () => void;
  /** Leave for the aftercare screen now (what "I'm ready to finish" does). */
  finish: () => void;
  /** A small, quiet line at the edge of the screen that fades by itself (the gentle check-in). Shows once only. */
  showCheckIn: () => void;
  movementHint: (show: boolean, touch: boolean) => void;
}

export function createHud(root: HTMLElement, handlers: HudHandlers): Hud {
  const abort = new AbortController();
  const timers: number[] = [];
  let ended = false;
  let menuPage: ReturnType<typeof mountScreen> | null = null;
  const bar = document.createElement("div");
  bar.className = "hud";
  bar.innerHTML = `
    <button type="button" id="pause-btn" class="hud-pause">Pause</button>
    <button type="button" id="eject-btn" class="hud-eject">Eject<span class="hud-exit-note">to a calm place</span></button>`;
  root.appendChild(bar);

  const menu = document.createElement("section");
  menu.className = "panel pause-menu";
  menu.hidden = true;
  menu.setAttribute("aria-labelledby", "pause-title");
  menu.innerHTML = `
    <header class="page-heading"><p class="eyebrow">There is no hurry</p><h2 id="pause-title">Paused</h2>
    <p class="page-lead">Take as long as you like.</p></header>
    <div class="actions pause-actions">
      <button class="button-primary" type="button" id="resume-btn">Resume <span aria-hidden="true">→</span></button>
      <button type="button" id="menu-light-btn" aria-describedby="menu-light-note">Open the way to the meadow</button>
      <button type="button" id="menu-settings-btn">Settings</button>
      <button type="button" id="menu-eject-btn">Eject to a calm place</button>
    </div><p class="small" id="menu-light-note">The forest will begin to clear. You can walk out at your own pace.</p>
    <fieldset class="intensity">
      <legend>How intense it is</legend>
      <label><input type="radio" name="pause-intensity" value="gentle" /><span><strong>Gentle</strong></span></label>
      <label><input type="radio" name="pause-intensity" value="standard" /><span><strong>Standard</strong></span></label>
      <label><input type="radio" name="pause-intensity" value="full" /><span><strong>Full</strong></span></label>
      <label><input type="radio" name="pause-intensity" value="custom" /><span><strong>Custom</strong></span></label>
      <div id="pause-custom" hidden></div>
      <p class="small">A change takes effect within a couple of seconds.</p>
    </fieldset>
`;
  root.appendChild(menu);

  const customSlot = menu.querySelector<HTMLElement>("#pause-custom")!;
  const syncCustom = (current: IntensityName) => {
    customSlot.replaceChildren(buildCustomPanel(handlers.currentCustom(), handlers.onCustom));
    customSlot.hidden = current !== "custom";
  };
  let paused = false;
  const pause = () => {
    if (paused || ended) return;
    paused = true;
    const pauseButton = bar.querySelector<HTMLButtonElement>('#pause-btn')!;
    pauseButton.disabled = true; pauseButton.textContent = 'Paused';
    menu.hidden = false;
    const current = handlers.currentIntensity();
    for (const r of menu.querySelectorAll<HTMLInputElement>('input[name="pause-intensity"]')) r.checked = r.value === current;
    syncCustom(current);
    handlers.onPause();
    menuPage = mountScreen(root, menu, { name: "pause", keepHud: true, onClose: resume });
  };
  const resume = () => {
    if (!paused) return;
    paused = false;
    const pauseButton = bar.querySelector<HTMLButtonElement>('#pause-btn')!;
    pauseButton.disabled = false; pauseButton.textContent = 'Pause';
    menu.hidden = true;
    menuPage?.dispose(); menuPage = null;
    handlers.onResume();
    bar.querySelector<HTMLButtonElement>('#pause-btn')?.focus();
  };
  const dispose = () => {
    ended = true;
    abort.abort();
    for (const timer of timers) window.clearTimeout(timer);
    menuPage?.dispose(); menuPage = null;
    bar.remove(); menu.remove(); endCard.remove();
    root.querySelectorAll('.check-in').forEach(node => node.remove());
  };
  const eject = () => {
    if (ended) return;
    paused = false;
    dispose();
    menu.hidden = true;
    bar.remove();
    handlers.onEject();
    showAftercare(root, handlers.aftercare());
  };

  bar.querySelector("#pause-btn")!.addEventListener("click", pause);
  bar.querySelector("#eject-btn")!.addEventListener("click", eject);
  menu.querySelector("#resume-btn")!.addEventListener("click", resume);
  menu.querySelector("#menu-eject-btn")!.addEventListener("click", eject);
  menu.querySelector("#menu-light-btn")!.addEventListener("click", () => {
    paused = false;
    menu.hidden = true;
    menuPage?.dispose(); menuPage = null;
    const pauseButton = bar.querySelector<HTMLButtonElement>('#pause-btn')!;
    pauseButton.disabled = false; pauseButton.textContent = 'Pause';
    handlers.onGoToLight();
    handlers.onResume();
  });
  menu.querySelector("#menu-settings-btn")!.addEventListener("click", () => {
    menu.hidden = true;
    handlers.onSettings();
  });
  for (const r of menu.querySelectorAll<HTMLInputElement>('input[name="pause-intensity"]')) {
    r.addEventListener("change", () => {
      customSlot.hidden = r.value !== "custom";
      handlers.onIntensity(r.value as IntensityName);
    });
  }

  // Esc opens Pause (not Eject); so does leaving the tab.
  window.addEventListener("keydown", (e) => {
    if (!e.defaultPrevented && e.key === "Escape" && root.dataset.view === 'experience') pause();
  }, { signal: abort.signal });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  }, { signal: abort.signal });

  // Finishing is always the player's choice. In the meadow a quiet end card appears, with "Finish" and "Stay a little
  // longer"; nothing ends by itself (no timers). If they stay, a small button remains so the way out is always there.
  const finish = document.createElement("button");
  finish.type = "button";
  finish.className = "hud-finish";
  finish.textContent = "I'm ready to finish";
  finish.hidden = true;
  const finishNow = () => {
    if (ended) return;
    dispose();
    finish.hidden = true;
    endCard.hidden = true;
    bar.remove();
    handlers.onFinish();
    showAftercare(root, handlers.aftercare());
  };
  finish.addEventListener("click", finishNow);
  bar.appendChild(finish);

  const endCard = document.createElement("section");
  endCard.className = "panel end-card";
  endCard.hidden = true;
  endCard.setAttribute("aria-labelledby", "end-title");
  endCard.innerHTML = `
    <h2 id="end-title">You found the way out.</h2>
    <p>You can rest here for as long as you like. When you are ready, there are ways to find support.</p>
    <div class="actions">
      <button type="button" id="end-finish">Finish</button>
      <button type="button" id="end-stay">Stay a little longer</button>
    </div>`;
  root.appendChild(endCard);
  endCard.querySelector("#end-finish")!.addEventListener("click", finishNow);
  endCard.querySelector("#end-stay")!.addEventListener("click", () => {
    endCard.hidden = true;
    finish.hidden = false;
    handlers.onStay();
  });
  let endShown = false;
  const showFinish = () => {
    if (endShown) return;
    endShown = true;
    endCard.hidden = false;
    endCard.querySelector<HTMLButtonElement>("#end-finish")!.focus();
  };

  // The gentle check-in: a quiet line at the edge of the screen, once only, that never pauses anything and fades by itself.
  let checkedIn = false;
  const showCheckIn = () => {
    if (checkedIn) return;
    checkedIn = true;
    const note = document.createElement("p");
    note.className = "check-in";
    note.setAttribute("role", "status");
    note.textContent = "You can stop whenever you like. Eject is top right.";
    root.appendChild(note);
    timers.push(window.setTimeout(() => note.classList.add("fade"), 12000));
    timers.push(window.setTimeout(() => note.remove(), 14000));
  };

  const movement = document.createElement("p");
  movement.className = "movement-hint";
  movement.setAttribute("role", "status");
  movement.hidden = true;
  bar.append(movement);
  const movementHint = (show: boolean, touch: boolean) => {
    if (movement.hidden === !show) return;
    movement.textContent = touch ? "Hold on the forest to walk. Slide left or right to turn." : "Use ↑ or W to walk. Use ← and →, or A and D, to turn.";
    movement.hidden = !show;
  };
  if (handlers.lightButton === false) {
    menu.querySelector<HTMLElement>("#menu-light-btn")!.hidden = true;
    menu.querySelector<HTMLElement>("#menu-light-note")!.hidden = true;
  }
  if (handlers.intensityChoice === false) menu.querySelector<HTMLElement>("fieldset.intensity")!.hidden = true;

  return { pause, eject, dispose, showFinish, showCheckIn, movementHint, finish: finishNow, showMenu: () => { menu.hidden = false; focusHeading(menu); } };
}
