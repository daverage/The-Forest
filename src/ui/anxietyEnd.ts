/**
 * The ending of the anxiety-only mode. After its time the picture fades, over several seconds, to a very dark screen (never fully
 * black: the scene is still faintly there, and Pause and Eject stay on top), then a short message appears about the people who live
 * with this every day, with a way to the final information screen. Nothing here ends the experience by surprise: the fade is slow,
 * the sound has been fading with it, and Eject was there the whole time.
 */
export interface AnxietyEndOptions {
  /** Seconds the picture takes to fade. */
  fadeSeconds: number;
  /** How dark it gets, 0 to 1 (never 1: the screen is never fully black). */
  endAlpha: number;
  /** "See what can help": on to the final information screen. */
  onSeeHelp: () => void;
  /** "Back to the start". */
  onStartAgain: () => void;
}

export interface AnxietyEnd {
  /** Begin the fade (once). */
  start: () => void;
  /** 0 to 1: how far the fade has gone, for fading the sound with it. */
  progress: (elapsedSinceStart: number) => number;
  readonly started: boolean;
  dispose: () => void;
}

export const ANXIETY_END_MESSAGE = {
  title: "That was about three minutes.",
  body: [
    "For many people, anxiety, panic and intrusive thoughts feel like this every day, and often nobody can see it. They go to work, look after their families and get through the day while it goes on inside their head.",
    "It isn't weakness, and it can't simply be switched off. Help works, but it has to be chosen again and again, and it is easier with people around you.",
  ],
} as const;

export function createAnxietyEnd(root: HTMLElement, o: AnxietyEndOptions): AnxietyEnd {
  const shade = document.createElement("div");
  shade.className = "anxiety-shade";
  shade.setAttribute("aria-hidden", "true");
  shade.style.transition = `background-color ${o.fadeSeconds}s ease-in`;
  root.appendChild(shade);

  let started = false;
  let disposed = false;
  let timer = 0;
  let card: HTMLElement | null = null;
  const dispose = () => {
    disposed = true;
    window.clearTimeout(timer);
    card?.remove();
    shade.remove();
  };
  const start = () => {
    if (started || disposed) return;
    started = true;
    // Never fully black: the scene stays faintly there under the shade.
    shade.style.backgroundColor = `rgba(2, 3, 4, ${Math.min(0.97, o.endAlpha)})`;
    timer = window.setTimeout(() => {
      if (disposed) return;
      card = document.createElement("section");
      card.className = "panel anxiety-end";
      card.setAttribute("role", "dialog");
      card.setAttribute("aria-labelledby", "anxiety-end-title");
      card.innerHTML = `
        <h2 id="anxiety-end-title">${ANXIETY_END_MESSAGE.title}</h2>
        ${ANXIETY_END_MESSAGE.body.map((p) => `<p>${p}</p>`).join("")}
        <div class="actions">
          <button type="button" id="anxiety-help">See what can help</button>
          <button type="button" id="anxiety-again">Back to the start</button>
        </div>`;
      root.appendChild(card);
      card.querySelector("#anxiety-help")!.addEventListener("click", () => {
        dispose();
        o.onSeeHelp();
      });
      card.querySelector("#anxiety-again")!.addEventListener("click", o.onStartAgain);
      card.querySelector<HTMLButtonElement>("#anxiety-help")!.focus();
    }, o.fadeSeconds * 1000 + 600);
  };

  return {
    start,
    dispose,
    progress: (t) => Math.min(1, Math.max(0, t / o.fadeSeconds)),
    get started() {
      return started;
    },
  };
}
