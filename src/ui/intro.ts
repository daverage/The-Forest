import { mountScreen, focusHeading } from "./screen";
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

export function showIntro(root: HTMLElement, intensity: IntensityName, worstFear: boolean, touch: boolean, onDone: () => void, onCancel: () => void = onDone): void {
  const cards = introCards(intensity, worstFear);
  const screen = document.createElement("section");
  screen.className = "intro";
  let page: ReturnType<typeof mountScreen> | null = null;
  let i = 0;
  const render = () => {
    const card = cards[i];
    const last = i === cards.length - 1;
    const c = controlsText(touch);
    const body =
      card === "headphones"
        ? `<h1>Headphones can help.</h1><p>Sound is a big part of this. If you can, use headphones and find a quiet place.</p>`
        : card === "worstFear"
          ? `<h1>Before you start</h1><p>If it feels comfortable, you can think of something that worries you. You do not have to bring anything personal to mind.</p>`
          : `<h1>How to move</h1><p>${c.how}</p><p class="small">${c.hint}</p>
             <div class="demo ${touch ? "touch" : "keys"}" aria-hidden="true"><span class="dot"></span></div>
             <p class="small">You can leave at any time with <strong>Eject</strong> at the top right. You'll be taken somewhere calm.</p>`;
    const symbols = {
      headphones: '<path d="M10 25v-5a14 14 0 0 1 28 0v5M10 22H7v12h8V22Zm28 0h3v12h-8V22Z"/>',
      worstFear: '<path d="M24 38S7 28 7 17a9 9 0 0 1 17-4 9 9 0 0 1 17 4c0 11-17 21-17 21Z"/>',
      controls: '<circle cx="24" cy="24" r="17"/><path d="m29 18-3 9-9 3 3-9 9-3Z"/>',
    };
    screen.innerHTML = `<div class="panel intro-card">
      <p class="eyebrow">Before the forest <span aria-hidden="true">/</span> ${i + 1} of ${cards.length}</p>
      <div class="intro-symbol" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none">${symbols[card]}</svg></div>
      ${body}<div class="intro-progress" aria-hidden="true">${cards.map((_, index) => `<span class="${index === i ? 'current' : index < i ? 'complete' : ''}"></span>`).join('')}</div>
      <div class="actions"><button class="button-primary" type="button" id="intro-next">${last ? "I'm ready" : "Continue"} <span aria-hidden="true">→</span></button><button class="button-quiet" type="button" id="intro-cancel">Not today · find support</button></div></div>`;
    if (!page) page = mountScreen(root,screen,{ name:'intro',replace:true,onClose:onCancel });
    screen.querySelector('#intro-cancel')!.addEventListener('click',() => page?.close());
    const next = screen.querySelector<HTMLButtonElement>("#intro-next")!;
    next.addEventListener("click", () => {
      if (last) {
        page?.dispose();
        onDone();
      } else {
        i += 1;
        render();
      }
    });
    focusHeading(screen);
  };
  render();
}
