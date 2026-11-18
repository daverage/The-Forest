// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFindCard } from "./findCard";
import type { Find } from "../world/finds";

const find = { x: 0, z: 0, rot: 0, kind: "stone", seed: 1, clear: 5, where: "Carved into the standing stone", text: { id: "anxiety", title: "Anxiety", body: ["One.", "Two."] } } as Find;
const pointer = (type: string, x: number, y: number) => new PointerEvent(type, { pointerId: 1, clientX: x, clientY: y, bubbles: true });

afterEach(() => {
  document.body.innerHTML = "";
  vi.useRealTimers();
});

describe("the words on a find", () => {
  it("opens the complete text in a reading panel, retains Eject and resumes on close", () => {
    const root = document.createElement("main");
    root.dataset.view = "experience";
    root.innerHTML = '<div class="hud"><button>Eject</button></div>';
    document.body.append(root);
    const reading = vi.fn();
    const card = createFindCard(root, .1, vi.fn(), null, reading);
    card.show(find);
    expect(root.querySelector(".find-card")!.textContent).not.toContain("One.");
    root.querySelector<HTMLButtonElement>(".find-read")!.click();
    expect(reading).toHaveBeenLastCalledWith(true);
    expect(root.dataset.view).toBe("reading");
    expect(root.querySelector(".reading-panel")!.textContent).toContain("One.Two.");
    expect(root.querySelector<HTMLElement>(".hud")!.hidden).toBe(false);
    root.querySelector<HTMLButtonElement>(".reading-panel button")!.click();
    expect(reading).toHaveBeenLastCalledWith(false);
    expect(root.dataset.view).toBe("experience");
    expect(card.open).toBe(true);
    card.dispose();
  });

  it("disposing during reading closes the panel and clears the reading pause", () => {
    const root = document.createElement("main"); document.body.append(root);
    const changed = vi.fn();
    const card = createFindCard(root, .1, vi.fn(), null, changed);
    card.show(find); root.querySelector<HTMLButtonElement>(".find-read")!.click();
    card.dispose();
    expect(root.querySelector(".page-reading")).toBeNull();
    expect(changed.mock.calls.map(([value]) => value)).toEqual([true, false]);
  });
  it("has a × button that closes it", () => {
    const onClose = vi.fn();
    const card = createFindCard(document.body, 0.1, onClose);
    card.show(find);
    const x = document.querySelector<HTMLButtonElement>(".find-close")!;
    expect(x.getAttribute("aria-label")).toBe("Close");
    x.click();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("a tap off the card closes it; a hold or a slide (walking, turning) does not", () => {
    const onClose = vi.fn();
    const scene = document.createElement("canvas");
    document.body.append(scene);
    const card = createFindCard(document.body, 0.1, onClose, scene);
    card.show(find);
    scene.dispatchEvent(pointer("pointerdown", 100, 100));
    scene.dispatchEvent(pointer("pointermove", 160, 100));
    scene.dispatchEvent(pointer("pointerup", 160, 100)); // a slide to turn
    expect(onClose).not.toHaveBeenCalled();
    const now = vi.spyOn(performance, "now");
    now.mockReturnValue(1000);
    scene.dispatchEvent(pointer("pointerdown", 100, 100));
    now.mockReturnValue(2500);
    scene.dispatchEvent(pointer("pointerup", 100, 100)); // a long hold to walk
    expect(onClose).not.toHaveBeenCalled();
    now.mockReturnValue(3000);
    scene.dispatchEvent(pointer("pointerdown", 100, 100));
    now.mockReturnValue(3120);
    scene.dispatchEvent(pointer("pointerup", 103, 101)); // a tap
    expect(onClose).toHaveBeenCalledTimes(1);
    now.mockRestore();
  });

  it("a tap does nothing when no words are showing", () => {
    const onClose = vi.fn();
    const scene = document.createElement("canvas");
    document.body.append(scene);
    const card = createFindCard(document.body, 0.1, onClose, scene);
    card.show(find);
    card.show(null);
    scene.dispatchEvent(pointer("pointerdown", 100, 100));
    scene.dispatchEvent(pointer("pointerup", 100, 100));
    expect(onClose).not.toHaveBeenCalled();
    expect(card.open).toBe(false);
  });
});
