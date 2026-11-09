/**
 * Aftercare (GDD: Responsible design → Afterwards). Every exit lands here:
 * finishing, ejecting, or coming back after closing the tab. A calm meadow, an
 * optional 60 s breathing animation, a warm message, what the guides meant, how
 * to support someone, and help. No score, no completion time, no share button.
 * Country detection and the "I'm under 18" toggle come in M5; until then the
 * help shown is for the United Kingdom, with Find A Helpline for everywhere else.
 */
import helplines from "./helplines.json";

type Contact = { name: string; phone?: string; text?: string };

function contactLine(h: Contact): string {
  const parts: string[] = [];
  if (h.phone) parts.push(`call <strong>${h.phone}</strong>`);
  if (h.text) parts.push(`text <strong>${h.text}</strong>`);
  return `<li>${h.name}: ${parts.join(" or ")}</li>`;
}

export function showAftercare(root: HTMLElement): void {
  const gb = helplines.countries.GB;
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

        <h3>What the animals meant</h3>
        <p>The three animals that appeared were three kinds of help:</p>
        <ul>
          <li><strong>The fox</strong>: friends, family and medical support. Reaching out, and letting people help: a friend, a relative, or your GP. For many people this is where it starts.</li>
          <li><strong>The rabbit</strong>: medication, taken as prescribed. Small, quick and easy to lose, and it works best when you keep going with it.</li>
          <li><strong>The deer</strong>: talking therapy, such as CBT or ERP. Slower and steadier, and it builds the longer you stay with it.</li>
        </ul>
        <p>Different people need different combinations, and some need only one or two.
           Decisions about medication belong with a GP or psychiatrist.
           The voices were still there at the end, but quieter. For many people, recovery
           means the thoughts lose their power, not that they disappear.</p>

        <h3>If you're supporting someone</h3>
        <ul>
          <li><strong>Listen without trying to fix.</strong> Being heard matters more than having an answer.</li>
          <li><strong>Don't argue with the thoughts.</strong> Reassurance feeds them. Acknowledge how it feels instead.</li>
          <li><strong>Help them keep going with their treatment.</strong> It works when it's kept up, especially on the days it feels pointless.</li>
        </ul>

        <h3>Help</h3>
        <p>Showing help for: ${gb.name}. If life is at risk, call <strong>${gb.emergency}</strong> or go to A&amp;E.</p>
        <ul>${(gb.talkNow as Contact[]).map(contactLine).join("")}</ul>
        <p>If you're under 18: ${(gb.youth as Contact[]).map((h) => `${h.name} ${h.phone ? "<strong>" + h.phone + "</strong>" : "text <strong>" + h.text + "</strong>"}`).join("; ")}.</p>
        <p>Elsewhere: <a href="${helplines.fallback.url}" target="_blank" rel="noopener">${helplines.fallback.name}</a> lists verified services in over 130 countries.</p>
        <p class="small">Help last checked ${gb.lastVerified}. Country selection is coming.</p>
      </div>
    </div>`;
  root.appendChild(screen);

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
