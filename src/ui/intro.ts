/**
 * The cards before the forest (GDD: The opening and Learning the controls): headphones, then "imagine your worst fear"
 * (Standard and Full only, because it asks a vulnerable person to bring their own fear in), then how to move for the
 * device in front of them. Each waits for a button, so nobody is hurried, and each can be skipped by Not today / Eject
 * on the next screen. Interface copy says "the experience", never "the game".
 */
import type { IntensityName } from "../state/intensity";

/** `worstFear` is whether this intensity asks for the "imagine your worst fear" card (Standard, Full, or Custom with the harsher voice lines). */

/** Which cards to show for an intensity (pure, so it is tested). */
export function introCards(intensity: IntensityName, worstFear = intensity !== "gentle"): Array<"headphones" | "worstFear" | "controls"> {
  return !worstFear ? ["headphones", "controls"] : ["headphones", "worstFear", "controls"];
}

export function controlsText(touch: boolean): { how: string; hint: string } {
  return touch
    ? { how: "Hold your thumb on the screen to walk. Slide it left or right to turn.", hint: "Slide it up to run." }
    : { how: "Press the up arrow (or W) to walk. Use left and right (or A and D) to turn.", hint: "Hold Shift to run. You can also drag with the mouse to look around." };
}

export function showIntro(root: HTMLElement, intensity: IntensityName, worstFear: boolean, touch: boolean, onDone: () => void): void {
  const cards = introCards(intensity, worstFear);
  const screen = document.createElement("section");
  screen.className = "intro";
  screen.setAttribute("role", "dialog");
  root.appendChild(screen);
  let i = 0;
  const render = () => {
    const card = cards[i];
    const last = i === cards.length - 1;
    const c = controlsText(touch);
    const body =
      card === "headphones"
        ? `<h2>Headphones, please.</h2><p>Sound is a big part of this. If you can, use headphones and find a quiet place.</p>`
        : card === "worstFear"
          ? `<h2>Before you start</h2><p>If you like, begin by imagining your worst fear in the world. You don't have to.</p>`
          : `<h2>How to move</h2><p>${c.how}</p><p class="small">${c.hint}</p>
             <div class="demo ${touch ? "touch" : "keys"}" aria-hidden="true"><span class="dot"></span></div>
             <p class="small">You can leave at any time with <strong>Eject</strong> at the top right. You'll be taken somewhere calm.</p>`;
    screen.innerHTML = `<div class="panel intro-card">${body}<div class="actions"><button type="button" id="intro-next">${last ? "I'm ready" : "Continue"}</button></div></div>`;
    const next = screen.querySelector<HTMLButtonElement>("#intro-next")!;
    next.addEventListener("click", () => {
      if (last) {
        screen.remove();
        onDone();
      } else {
        i += 1;
        render();
      }
    });
    next.focus();
  };
  render();
}
