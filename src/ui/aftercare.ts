/**
 * Aftercare (GDD: Responsible design → Afterwards). Every exit lands here:
 * finishing, ejecting, or coming back after closing the tab. A calm meadow, an
 * optional 60 s breathing animation, a warm message, what the guides meant, how
 * to support someone, and help. No score, no completion time, no share button.
 * Help is for the country the browser suggests (time zone, then language), which the person can change, with an
 * "I'm under 18" toggle and Find A Helpline for everywhere else. Numbers come only from helplines.json.
 */
import helplines from "./helplines.json";
import { detectCountry } from "./country";

type Contact = { name: string; phone?: string; text?: string };
type Country = { name: string; lastVerified: string; emergency: string; talkNow: Contact[]; youth: Contact[] };

function contactLine(h: Contact): string {
  const parts: string[] = [];
  if (h.phone) parts.push(`call <strong>${h.phone}</strong>`);
  if (h.text) parts.push(`text <strong>${h.text}</strong>`);
  return `<li>${h.name}: ${parts.join(" or ")}</li>`;
}

/** The help block for one country: emergency number, places to talk now, and (if asked) services for under 18s. Numbers come only from helplines.json. */
export function helpHtml(code: string, under18: boolean): string {
  const c = (helplines.countries as unknown as Record<string, Country>)[code];
  if (!c) return `<p>Find a service near you with <a href="${helplines.fallback.url}" target="_blank" rel="noopener">${helplines.fallback.name}</a>, which lists verified services in over 130 countries.</p>`;
  return `
    <p>If life is at risk, call <strong>${c.emergency}</strong> or go to your nearest emergency department.</p>
    <ul>${c.talkNow.map(contactLine).join("")}</ul>
    ${under18 ? `<p>If you're under 18:</p><ul>${c.youth.map(contactLine).join("")}</ul>` : ""}
    <p class="small">Help last checked ${c.lastVerified}.</p>`;
}

export interface AftercareOptions {
  /** Offered as a secondary choice after an unfinished session (never the main button). */
  onContinue?: () => void;
  /** Called when the person leaves aftercare for the credits. */
  onCredits?: () => void;
  /** Offered next to Continue: go back to the start instead (forgets the saved progress). */
  onStartAgain?: () => void;
  /** After the anxiety-only mode: no animals appeared, so the part about what they meant is left out, and the message says so. */
  anxietyOnly?: boolean;
}

const ANIMALS_NOTE = `        <h3>What the animals meant</h3>
        <p>The three animals that appeared were three kinds of help:</p>
        <ul>
          <li><strong>The fox</strong>: friends, family and medical support. Reaching out, and letting people help: a friend, a relative, or your GP. For many people this is where it starts.</li>
          <li><strong>The rabbit</strong>: medication, taken as prescribed. Small, quick and easy to lose, and it works best when you keep going with it.</li>
          <li><strong>The deer</strong>: talking therapy, such as CBT or ERP. Slower and steadier, and it builds the longer you stay with it.</li>
        </ul>
        <p>Different people need different combinations, and some need only one or two.
           Decisions about medication belong with a GP or psychiatrist.
           The voices were still there at the end, but quieter. For many people, recovery
           means the thoughts lose their power, not that they disappear.</p>`;

const ANXIETY_ONLY_NOTE = `        <h3>What you saw</h3>
        <p>This showed only the anxiety: the dread building, the whispers, the heartbeat and the way the world closes in. There was nothing to follow, because for a lot of people that is how it feels from the inside.</p>
        <p>Recovery is real, and it usually starts with telling someone: a friend, a relative or a GP. Treatments such as talking therapy and, for some people, medication work, and they work best when they are kept up on the days it feels pointless. Decisions about medication belong with a GP or psychiatrist.</p>`;

export function showAftercare(root: HTMLElement, options: AftercareOptions = {}): void {
  const known = helplines.countries as unknown as Record<string, Country>;
  let code = detectCountry(navigator.languages ?? [navigator.language], Intl.DateTimeFormat().resolvedOptions().timeZone, known) ?? "";
  let under18 = false;
  const screen = document.createElement("section");
  screen.className = "aftercare";
  screen.setAttribute("aria-labelledby", "aftercare-title");
  screen.innerHTML = `
    <div class="aftercare-scroll">
      <div class="panel">
        <h2 id="aftercare-title">You're safe. Take a moment.</h2>
        <p>What you felt is a small taste of what some people live with every day.
           If it felt familiar, you're not alone, and help works.</p>

        <div class="breathe" id="breathe" hidden aria-live="polite">
          <div class="breathe-circle" aria-hidden="true"></div>
          <p id="breathe-text">Breathe in…</p>
        </div>
        <div class="actions"><button type="button" id="breathe-btn">Breathe with me for a minute</button></div>

${options.anxietyOnly ? ANXIETY_ONLY_NOTE : ANIMALS_NOTE}

        <h3>If you're supporting someone</h3>
        <ul>
          <li><strong>Listen without trying to fix.</strong> Being heard matters more than having an answer.</li>
          <li><strong>Don't argue with the thoughts.</strong> Reassurance feeds them. Acknowledge how it feels instead.</li>
          <li><strong>Help them keep going with their treatment.</strong> It works when it's kept up, especially on the days it feels pointless.</li>
        </ul>

        <h3>Help</h3>
        <div class="help-controls">
          <label class="row" for="help-country"><span>Where are you?</span>
            <select id="help-country">
              ${Object.entries(known).map(([k, v]) => `<option value="${k}"${k === code ? " selected" : ""}>${v.name}</option>`).join("")}
              <option value=""${code === "" ? " selected" : ""}>Somewhere else</option>
            </select></label>
          <label class="row check" for="help-under18"><input type="checkbox" id="help-under18" /><span>I'm under 18</span></label>
        </div>
        <div id="help-body"></div>
        <p>Anywhere in the world: <a href="${helplines.fallback.url}" target="_blank" rel="noopener">${helplines.fallback.name}</a>.</p>
        ${options.onContinue ? `<hr /><p class="small">If you stopped part-way and would like to carry on from where you were, you can. There's no need.</p>
          <div class="actions"><button type="button" id="continue-btn">Carry on from where I was</button>
          ${options.onStartAgain ? '<button type="button" id="again-btn">Go to the start instead</button>' : ""}</div>` : ""}
        <div class="actions"><button type="button" id="aftercare-credits">Credits</button></div>
      </div>
    </div>`;
  root.appendChild(screen);

  const body = screen.querySelector<HTMLElement>("#help-body")!;
  const draw = () => (body.innerHTML = helpHtml(code, under18));
  draw();
  screen.querySelector("#help-country")!.addEventListener("change", (e) => {
    code = (e.target as HTMLSelectElement).value;
    draw();
  });
  screen.querySelector("#help-under18")!.addEventListener("change", (e) => {
    under18 = (e.target as HTMLInputElement).checked;
    draw();
  });
  screen.querySelector("#continue-btn")?.addEventListener("click", () => {
    screen.remove();
    options.onContinue?.();
  });
  screen.querySelector("#again-btn")?.addEventListener("click", () => {
    screen.remove();
    options.onStartAgain?.();
  });
  screen.querySelector("#aftercare-credits")!.addEventListener("click", () => {
    screen.hidden = true;
    options.onCredits?.();
  });

  // Optional 60 s guided breathing: 4 s in, 6 s out.
  const btn = screen.querySelector<HTMLButtonElement>("#breathe-btn")!;
  const box = screen.querySelector<HTMLElement>("#breathe")!;
  const text = screen.querySelector<HTMLElement>("#breathe-text")!;
  let timer: number | undefined;
  btn.addEventListener("click", () => {
    if (timer !== undefined) return;
    btn.hidden = true;
    box.hidden = false;
    let t = 0;
    const tick = () => {
      const phase = t % 10;
      text.textContent = phase < 4 ? "Breathe in…" : "Breathe out slowly…";
      box.dataset.phase = phase < 4 ? "in" : "out";
      t += 1;
      if (t > 60) {
        window.clearInterval(timer);
        timer = undefined;
        box.hidden = true;
        btn.hidden = false;
        btn.textContent = "Breathe with me again";
      }
    };
    tick();
    timer = window.setInterval(tick, 1000);
  });
}
