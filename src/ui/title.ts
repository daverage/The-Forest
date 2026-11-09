/**
 * Title screen and content note (GDD: Responsible design → Before you start).
 * Placeholder: intensity choice, silent preview and the help page come next.
 * Interface copy says "the experience", never "the game".
 */
export interface TitleHandlers {
  onBegin: () => void;
}

export function showTitle(root: HTMLElement, handlers: TitleHandlers): void {
  root.innerHTML = `
    <section class="panel" aria-labelledby="title">
      <h1 id="title">The Forest</h1>
      <p>Please use headphones.</p>
      <p>This is an experience, not a game. It tries to show what anxiety, panic and
         intrusive thoughts can feel like from the inside. It is meant to be uncomfortable.
         You can stop at any time.</p>
      <div class="actions">
        <button id="begin" type="button">Begin</button>
      </div>
      <p class="small">Development build. Content note, intensity and safety features are not yet implemented.</p>
    </section>`;

  root.querySelector<HTMLButtonElement>("#begin")!.addEventListener("click", () => {
    root.innerHTML = "";
    handlers.onBegin();
  });
}
