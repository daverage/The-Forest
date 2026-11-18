/**
 * Explore's discovery prompt fades in near an object. Read opens its complete text on a scrollable page and asks the owner
 * to pause the experience; Close or Escape returns to the forest. Eject remains available. The prompt's × or a tap on the
 * forest dismisses the prompt until the player walks away and returns.
 */
import type { Find } from "../world/finds";
import { mountScreen } from "./screen";

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** A tap: let go within this long and this far of where it started (a hold to walk, or a slide to turn, is not a tap). */
const TAP_MS = 300;
const TAP_PX = 12;

/**
 * `onClose`: the player closed the words (the × button, or a tap anywhere off the card); they stay closed until the player walks
 * away from that find. `tapArea`: where a tap off the card closes it (the experience's canvas).
 */
export function createFindCard(root: HTMLElement, fadeSeconds: number, onClose: () => void = () => {}, tapArea: HTMLElement | null = null, onReadingChange: (reading: boolean) => void = () => {}): { show: (find: Find | null) => void; readonly open: boolean; dispose: () => void } {
  const card = document.createElement("section");
  card.className = "find-card";
  card.setAttribute("aria-live", "polite");
  card.style.transition = `opacity ${fadeSeconds}s ease`;
  card.style.opacity = "0";
  root.appendChild(card);
  let hideTimer = 0;
  let open = false;
  let current: Find | null = null;
  let reader: ReturnType<typeof mountScreen> | null = null;
  const close = () => {
    if (open) onClose();
  };
  card.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest(".find-close")) close();
    if ((e.target as HTMLElement).closest(".find-read") && current && !reader) {
      const page = document.createElement("section");
      page.className = "panel reading-panel";
      page.innerHTML = `<div class="reading-tools"><p class="eyebrow">A moment in the forest</p><button class="button-quiet" type="button">Close <span aria-hidden="true">×</span></button></div><p class="small">${esc(current.where)}</p><h1>${esc(current.text.title)}</h1>${current.text.body.map(p => `<p>${esc(p)}</p>`).join("")}<div class="actions"><button class="button-primary" type="button">Close and return to the forest</button></div>`;
      onReadingChange(true);
      reader = mountScreen(root, page, { name: "reading", keepHud: true, onClose: () => {}, onDispose: () => { reader = null; onReadingChange(false); } });
      for (const button of page.querySelectorAll("button")) button.addEventListener("click", () => reader?.close());
    }
  });
  // A tap off the card (on the scene) closes it too: easy on a phone, where the × is small under a thumb.
  const abort = new AbortController();
  let down: { id: number; x: number; y: number; t: number } | null = null;
  tapArea?.addEventListener("pointerdown", (e) => (down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }), { signal: abort.signal });
  tapArea?.addEventListener("pointerup", (e) => {
    if (down && e.pointerId === down.id && performance.now() - down.t < TAP_MS && Math.hypot(e.clientX - down.x, e.clientY - down.y) < TAP_PX) close();
    down = null;
  }, { signal: abort.signal });
  return {
    show(find) {
      if (find === current && open) return;
      reader?.dispose();
      current = find;
      window.clearTimeout(hideTimer);
      if (!find) {
        open = false;
        card.style.opacity = "0";
        hideTimer = window.setTimeout(() => (card.innerHTML = ""), fadeSeconds * 1000);
        return;
      }
      open = true;
      card.innerHTML = `<button type="button" class="find-close" aria-label="Close">×</button><div><p class="find-where">${esc(find.where)}</p><h2>${esc(find.text.title)}</h2></div><button type="button" class="find-read">Read <span aria-hidden="true">↗</span></button>`;
      // Next frame, so the fade runs from 0 even when one card replaces another.
      card.style.opacity = "0";
      requestAnimationFrame(() => requestAnimationFrame(() => (card.style.opacity = "1")));
    },
    get open() {
      return open;
    },
    dispose() {
      reader?.dispose();
      window.clearTimeout(hideTimer);
      abort.abort();
      card.remove();
    },
  };
}
