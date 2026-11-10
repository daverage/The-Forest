/**
 * Title screen and content note (GDD: Responsible design → Before you start). The full content note, an intensity
 * choice, a short silent preview, settings, credits, and "Not today" (which goes to the help page).
 * Interface copy says "the experience", never "the game".
 */
import type { CustomIntensity, IntensityName } from "../state/intensity";
import { buildCustomPanel } from "./customPanel";
import helplines from "./helplines.json";

export interface BeginOptions {
  intensity: IntensityName;
  /** Show the tuning panel (testing only). */
  devPanel: boolean;
  /** A silent look at the forest: no voices, no sound at all, ends by itself. */
  preview?: boolean;
  /** Resume from saved progress (offered after an unfinished session). */
  resume?: boolean;
  /** The player's Custom dials, when "Custom" was chosen. */
  custom?: CustomIntensity;
  /** "journey": the whole experience, with the guides and the way out. "anxiety": only the anxiety, for about three minutes. */
  mode?: "journey" | "anxiety";
}

export interface TitleHandlers {
  onBegin: (options: BeginOptions) => void;
  onSettings: () => void;
  onCredits: () => void;
}

export function showTitle(root: HTMLElement, handlers: TitleHandlers, custom: CustomIntensity, onCustomChange: (c: CustomIntensity) => void): void {
  root.innerHTML = `
    <section class="panel title" aria-labelledby="title">
      <h1 id="title">The Forest</h1>
      <p><strong>Please use headphones.</strong></p>
      <p>This is an experience, not a game. It tries to show what anxiety, panic and
         intrusive thoughts can feel like from the inside.</p>
      <p>You will walk through a dark forest that seems to have no end. Whispering voices
         will say cruel things about you, such as "you're worthless" and "everyone hates you".
         You'll hear a heartbeat getting faster, and distorted music. Your vision will blur and,
         at higher intensities, fill with static at the edges. It is meant to be uncomfortable.</p>
      <p>There are no jump scares and no flashing lights. You can't fail. You can stop at any
         time with <strong>Eject</strong> (top right), and you'll always be taken somewhere calm.
         It takes about five to ten minutes.</p>
      <p><strong>It may not be right for you if:</strong></p>
      <ul>
        <li>you're struggling right now, or have recently been in crisis</li>
        <li>you live with panic attacks or PTSD, or hear voices, and haven't talked this through with someone who supports you</li>
        <li>you've recently been bereaved</li>
        <li>you're under 14 (if you're 14 to 17, please play with an adult you trust nearby)</li>
      </ul>
      <p>It's fine to close this and come back another day, or never. That's a good decision, not a failure.</p>

      <fieldset class="intensity mode">
        <legend>What would you like to see?</legend>
        <label><input type="radio" name="mode" value="journey" checked />
          <span><strong>The whole experience</strong>: the dread, and then the help that eases it. About three to four minutes.</span></label>
        <label><input type="radio" name="mode" value="anxiety" />
          <span><strong>Only the anxiety</strong>: about three minutes, with nothing to follow and no way out. It ends quietly, with a message about the people who live with this every day.</span></label>
      </fieldset>

      <fieldset class="intensity">
        <legend>How intense should it be?</legend>
        <label><input type="radio" name="intensity" value="gentle" checked />
          <span><strong>Gentle</strong>: mild voices, a calm heartbeat. Best for a first time.</span></label>
        <label><input type="radio" name="intensity" value="standard" />
          <span><strong>Standard</strong>: harsher voices, more at once.</span></label>
        <label><input type="radio" name="intensity" value="full" />
          <span><strong>Full</strong>: the closest picture of a bad day.</span></label>
        <label><input type="radio" name="intensity" value="custom" />
          <span><strong>Custom</strong>: choose each one yourself.</span></label>
        <div id="custom-slot" hidden></div>
        <p class="small">You can change this at any time from Pause.</p>
      </fieldset>

      <div class="actions">
        <button id="begin" type="button">Choose this and begin</button>
        <button id="preview" type="button">Watch a short silent preview</button>
        <a class="button" id="not-today" href="${helplines.fallback.url}" target="_blank" rel="noopener">Not today</a>
      </div>
      <div class="actions">
        <button id="settings" type="button">Settings</button>
        <button id="credits" type="button">Credits</button>
      </div>

      <label class="small dev"><input type="checkbox" id="dev-panel" /> Show tuning panel (for testing)</label>
      <p class="small privacy">We count how many people begin and finish, and nothing else: no cookies, no names, nothing about your device. If your browser says Do Not Track, we don't count you.</p>
    </section>`;

  let currentCustom = custom;
  const slot = root.querySelector<HTMLElement>("#custom-slot")!;
  slot.appendChild(buildCustomPanel(custom, (c) => {
    currentCustom = c;
    onCustomChange(c);
  }));
  for (const r of root.querySelectorAll<HTMLInputElement>('input[name="intensity"]')) {
    r.addEventListener("change", () => (slot.hidden = root.querySelector<HTMLInputElement>('input[name="intensity"]:checked')!.value !== "custom"));
  }

  const begin = (extra: Partial<BeginOptions>) => {
    const intensity = root.querySelector<HTMLInputElement>('input[name="intensity"]:checked')!.value as IntensityName;
    const devPanel = root.querySelector<HTMLInputElement>("#dev-panel")!.checked;
    const mode = root.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value === "anxiety" ? "anxiety" : "journey";
    root.innerHTML = "";
    handlers.onBegin({ intensity, devPanel, custom: currentCustom, mode, ...extra });
  };
  root.querySelector("#begin")!.addEventListener("click", () => begin({}));
  root.querySelector("#preview")!.addEventListener("click", () => begin({ intensity: "gentle", preview: true, mode: "journey" }));
  root.querySelector("#settings")!.addEventListener("click", () => {
    root.innerHTML = "";
    handlers.onSettings();
  });
  root.querySelector("#credits")!.addEventListener("click", () => {
    root.innerHTML = "";
    handlers.onCredits();
  });
}
