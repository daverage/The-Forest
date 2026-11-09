/**
 * Landscape prompt for phones (GDD: Controls → Phones: landscape). Browsers
 * can't reliably lock orientation, so when a phone is upright the experience
 * pauses and shows a calm card. "Continue anyway" is offered in case the phone's
 * rotation is locked, and is remembered for the session.
 */
export interface OrientationHandlers {
  onPortrait: () => void;
  onLandscape: () => void;
}

export function watchOrientation(root: HTMLElement, handlers: OrientationHandlers): void {
  const isPhone = window.matchMedia("(pointer: coarse)").matches;
  if (!isPhone) return;

  let dismissed = false;
  let shown = false;
  const card = document.createElement("section");
  card.className = "panel rotate-card";
  card.hidden = true;
  card.setAttribute("role", "dialog");
  card.setAttribute("aria-labelledby", "rotate-title");
  card.innerHTML = `
    <div class="rotate-icon" aria-hidden="true">&#x21BB;</div>
    <h2 id="rotate-title">Turn your phone sideways to continue</h2>
    <p>The forest is wider than it is tall.</p>
    <div class="actions"><button type="button" id="rotate-anyway">Continue anyway</button></div>`;
  root.appendChild(card);

  const check = () => {
    const portrait = window.innerHeight > window.innerWidth;
    if (portrait && !dismissed && !shown) {
      shown = true;
      card.hidden = false;
      handlers.onPortrait();
    } else if ((!portrait || dismissed) && shown) {
      shown = false;
      card.hidden = true;
      handlers.onLandscape();
    }
  };
  card.querySelector("#rotate-anyway")!.addEventListener("click", () => {
    dismissed = true;
    check();
  });
  window.addEventListener("resize", check);
  window.addEventListener("orientationchange", check);
  check();
}
