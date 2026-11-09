/**
 * Title screen and content note (GDD: Responsible design → Before you start).
 * Interim version: the condensed content note, an intensity choice and "Not today".
 * Still to come: silent preview, controls card, country-based help page.
 * Interface copy says "the experience", never "the game".
 */
import type { IntensityName } from "../state/intensity";
import helplines from "./helplines.json";

export interface BeginOptions {
  intensity: IntensityName;
  /** Show the tuning panel (testing only). */
  devPanel: boolean;
}

export interface TitleHandlers {
  onBegin: (options: BeginOptions) => void;
}

export function showTitle(root: HTMLElement, handlers: TitleHandlers): void {
  root.innerHTML = `
    <section class="panel title" aria-labelledby="title">
      <h1 id="title">The Forest</h1>
      <p><strong>Please use headphones.</strong></p>
      <p>This is an experience, not a game. It tries to show what anxiety, panic and
         intrusive thoughts can feel like from the inside.</p>
      <p>You will walk through a dark forest that seems to have no end. Whispering voices
         will say cruel things about you, like "you're worthless" and "everyone hates you".
         You'll hear a heartbeat getting faster. It is meant to be uncomfortable.</p>
      <p>There are no jump scares and no flashing lights. You can't fail. You can stop at any
         time with <strong>Eject</strong> (top right), and you'll be taken somewhere calm.</p>
      <p>It may not be right for you if you're struggling right now, have recently been in
         crisis or been bereaved, live with panic attacks or PTSD or hear voices and haven't
         talked it through with someone who supports you, or are under 14 (if you're 14 to 17,
         please play with an adult you trust nearby). It's fine to close this and come back
         another day, or never. That's a good decision, not a failure.</p>

      <fieldset class="intensity">
        <legend>How intense should it be?</legend>
        <label><input type="radio" name="intensity" value="gentle" checked />
          <span><strong>Gentle</strong>: mild voices, a calm heartbeat. Best for a first time.</span></label>
        <label><input type="radio" name="intensity" value="standard" />
          <span><strong>Standard</strong>: harsher voices, more at once.</span></label>
        <label><input type="radio" name="intensity" value="full" />
          <span><strong>Full</strong>: the closest picture of a bad day.</span></label>
      </fieldset>

      <p class="small">Walk with the arrow keys or W and S, turn with left and right or A and D.
         On a phone, hold to walk and slide to turn (coming soon).</p>

      <div class="actions">
        <button id="begin" type="button">Choose this and begin</button>
        <a class="button" id="not-today" href="${helplines.fallback.url}" target="_blank" rel="noopener">Not today</a>
      </div>

      <label class="small dev"><input type="checkbox" id="dev-panel" /> Show tuning panel (for testing)</label>
      <p class="small">Development build. The full safety screens are still being built.</p>
    </section>`;

  root.querySelector<HTMLButtonElement>("#begin")!.addEventListener("click", () => {
    const intensity = root.querySelector<HTMLInputElement>('input[name="intensity"]:checked')!.value as IntensityName;
    const devPanel = root.querySelector<HTMLInputElement>("#dev-panel")!.checked;
    root.innerHTML = "";
    handlers.onBegin({ intensity, devPanel });
  });
}
