// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { createAnxietyEnd } from "./anxietyEnd";
afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });
it("Eject during the fade cancels the pending ending and removes its shade", () => {
  vi.useFakeTimers();
  const root = document.createElement("div");
  document.body.append(root);
  const end = createAnxietyEnd(root, { fadeSeconds: 9, endAlpha: 0.95, onSeeHelp: vi.fn(), onStartAgain: vi.fn() });
  end.start();
  end.dispose();
  const aftercare = document.createElement("button");
  root.append(aftercare);
  aftercare.focus();
  vi.advanceTimersByTime(12000);
  expect(root.querySelector(".anxiety-end")).toBeNull();
  expect(root.querySelector(".anxiety-shade")).toBeNull();
  expect(document.activeElement).toBe(aftercare);
});
