import { mountScreen } from "./screen";
/**
 * Title screen and content note (GDD: Responsible design → Before you start). The full content note, an intensity
 * choice, a short silent preview, settings, credits, and "Not today" (which goes to the help page).
 * Interface copy says "the experience", never "the game".
 */
import type { CustomIntensity, IntensityName } from "../state/intensity";
import { buildCustomPanel } from "./customPanel";
import { showAftercare } from "./aftercare";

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
  /** "journey": the whole experience, with the guides and the way out. "anxiety": only the anxiety, for about three minutes.
   *  "explore": a calm daytime forest to wander in, with a meadow all round it; nothing frightening. */
  mode?: "journey" | "anxiety" | "explore";
}

export interface TitleHandlers {
  onBegin: (options: BeginOptions) => void;
  onSettings: () => void;
  onCredits: () => void;
}

export function showTitle(root: HTMLElement, handlers: TitleHandlers, custom: CustomIntensity, onCustomChange: (c: CustomIntensity) => void): void {
  const screen = document.createElement("section");
  screen.innerHTML = `
    <section class="panel title" aria-labelledby="title">
      <header class="page-heading title-heading">
      <p class="eyebrow">A walk through anxiety, and a way towards relief</p>
      <h1 id="title">The Forest<span class="title-attribution">Sound effects by elevenlabs.io</span></h1>
      <p class="page-lead">An experience of anxiety, panic and intrusive thoughts, told through a walk in the woods.</p>
      <p class="quiet-note">Headphones recommended <span aria-hidden="true">·</span> Phone or desktop <span aria-hidden="true">·</span> Go at your own pace</p>
      </header>
      <div class="title-layout">
      <section class="content-note" aria-labelledby="before-title">
      <p class="eyebrow">Before you begin</p>
      <h2 id="before-title">A little care, first.</h2>
      <p>This is an experience, not a game. It tries to show what anxiety, panic and intrusive thoughts can feel like from the inside.</p>
      <p>You will walk through a dark forest that seems to have no end. Whispering voices
         will say cruel things about you, such as "you're worthless" and "everyone hates you".
         You'll hear a heartbeat getting faster, and distorted music. Your vision will blur and,
         at higher intensities, fill with static at the edges. It is meant to be uncomfortable.</p>
      <p>There are no jump scares and no flashing lights. You can't fail. You can stop at any
         time with <strong>Eject</strong> (top right), and you'll always be taken somewhere calm.
         Following the animals usually takes about three to four minutes. You can stay in the meadow for as long as you like.</p>
      <p><strong>It may not be right for you if:</strong></p>
      <ul>
        <li>you're struggling right now, or have recently been in crisis</li>
        <li>you live with panic attacks or PTSD, or hear voices, and haven't talked this through with someone who supports you</li>
        <li>you've recently been bereaved</li>
        <li>you're under 14 (if you're 14 to 17, please play with an adult you trust nearby)</li>
      </ul>
      <p>It's fine to close this and come back another day, or never. That's a good decision, not a failure.</p>
      <button class="button-quiet" id="not-today" type="button">Not today · find support <span aria-hidden="true">↗</span></button>
      </section>
      <div class="title-choices">
      <fieldset class="intensity mode">
        <legend>What would you like to see?</legend>
        <label><input type="radio" name="mode" value="journey" checked />
          <span><strong>The whole experience</strong> The dread, and then the help that eases it. About three to four minutes.</span></label>
        <label><input type="radio" name="mode" value="anxiety" />
          <span><strong>Only the anxiety</strong> About three minutes, without the guides or meadow. You can still pause or leave at any time. It ends quietly, with a message about the people who live with this every day.</span></label>
        <label><input type="radio" name="mode" value="explore" />
          <span><strong>Explore the forest</strong> A calm walk through the same forest by day, with happy music and nothing frightening. It is different every time. Walk in any direction for about five minutes and you reach a meadow. Stay as long as you like.</span></label>
      </fieldset>

      <fieldset class="intensity" id="intensity-choice">
        <legend>How intense should it be?</legend>
        <label><input type="radio" name="intensity" value="gentle" checked />
          <span><strong>Gentle</strong> Fewer voices and softer effects. A gentler place to start.</span></label>
        <label><input type="radio" name="intensity" value="standard" />
          <span><strong>Standard</strong> Harsher voices, more at once.</span></label>
        <label><input type="radio" name="intensity" value="full" />
          <span><strong>Full</strong> Stronger voices and effects, including panic and hopelessness.</span></label>
        <label><input type="radio" name="intensity" value="custom" />
          <span><strong>Custom</strong> Choose each one yourself.</span></label>
        <div id="custom-slot" hidden></div>
        <p class="small">You can change this at any time from Pause.</p>
      </fieldset>

      <div class="actions">
        <button class="button-primary" id="begin" type="button">Choose this and begin <span aria-hidden="true">→</span></button>
        <button class="button-quiet" id="preview" type="button">Watch a short silent preview</button>
      </div>
      </div></div>
      <div class="title-utilities">
      <div class="actions">
        <button id="settings" type="button">Settings</button>
        <button id="credits" type="button">Credits</button>
      </div>

      <label class="small dev"><input type="checkbox" id="dev-panel" /> Show tuning panel (for testing)</label>
      <p class="small privacy">Your settings and unfinished progress are saved on this device when storage is available. Anonymous usage counts are off unless this site's host enables them, and respect Do Not Track. External support links have their own privacy policies.</p>
      </div>
    </section>`;

  const page = mountScreen(root, screen, { name: "title", replace: true });
  let currentCustom = custom;
  const slot = root.querySelector<HTMLElement>("#custom-slot")!;
  slot.appendChild(buildCustomPanel(custom, (c) => {
    currentCustom = c;
    onCustomChange(c);
  }));
  // Explore has nothing to make more or less intense, so the choice is hidden while it is picked.
  const intensityChoice = root.querySelector<HTMLElement>("#intensity-choice")!;
  for (const r of root.querySelectorAll<HTMLInputElement>('input[name="mode"]')) {
    r.addEventListener("change", () => (intensityChoice.hidden = root.querySelector<HTMLInputElement>('input[name="mode"]:checked')!.value === "explore"));
  }
  for (const r of root.querySelectorAll<HTMLInputElement>('input[name="intensity"]')) {
    r.addEventListener("change", () => (slot.hidden = root.querySelector<HTMLInputElement>('input[name="intensity"]:checked')!.value !== "custom"));
  }

  const begin = (extra: Partial<BeginOptions>) => {
    const intensity = root.querySelector<HTMLInputElement>('input[name="intensity"]:checked')!.value as IntensityName;
    const devPanel = root.querySelector<HTMLInputElement>("#dev-panel")!.checked;
    const picked = root.querySelector<HTMLInputElement>('input[name="mode"]:checked')?.value;
    const mode = picked === "anxiety" || picked === "explore" ? picked : "journey";
    page.dispose();
    handlers.onBegin({ intensity, devPanel, custom: currentCustom, mode, ...extra });
  };
  root.querySelector("#not-today")!.addEventListener("click", () => {
    page.dispose();
    showAftercare(root, { helpOnly: true, onStartAgain: () => showTitle(root, handlers, currentCustom, onCustomChange) });
  });
  root.querySelector("#begin")!.addEventListener("click", () => begin({}));
  root.querySelector("#preview")!.addEventListener("click", () => begin({ intensity: "gentle", preview: true, mode: "journey" }));
  root.querySelector("#settings")!.addEventListener("click", () => {
    page.dispose();
    handlers.onSettings();
  });
  root.querySelector("#credits")!.addEventListener("click", () => {
    page.dispose();
    handlers.onCredits();
  });
}
