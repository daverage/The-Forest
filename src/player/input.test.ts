import { describe, expect, it } from "vitest";
import { HeldKeys, keysToMove } from "./input";

describe("held keys", () => {
  it("Shift let go before W does not leave W held (the stuck walk)", () => {
    const k = new HeldKeys();
    k.down({ code: "ShiftLeft", key: "Shift" });
    k.down({ code: "KeyW", key: "W" });
    expect(keysToMove(k)).toEqual({ forward: 1, turn: 0, run: true });
    k.up({ code: "ShiftLeft", key: "Shift", shiftKey: false });
    k.up({ code: "KeyW", key: "w", shiftKey: false });
    expect(keysToMove(k)).toEqual({ forward: 0, turn: 0, run: false });
  });

  it("Cmd held (a Mac sends no keyups then) lets go of everything", () => {
    const k = new HeldKeys();
    k.down({ code: "ArrowLeft", key: "ArrowLeft" });
    k.down({ code: "MetaLeft", key: "Meta", metaKey: true });
    expect(k.size).toBe(0);
    k.down({ code: "KeyD", key: "d", metaKey: true }); // Cmd+D: its keyup never comes
    k.up({ code: "MetaLeft", key: "Meta" });
    expect(keysToMove(k).turn).toBe(0);
  });

  it("a missing Shift keyup is put right by the next keyup", () => {
    const k = new HeldKeys();
    k.down({ code: "ShiftRight", key: "Shift" });
    k.down({ code: "ArrowUp", key: "ArrowUp" });
    k.up({ code: "ArrowUp", key: "ArrowUp", shiftKey: false });
    expect(keysToMove(k).run).toBe(false);
  });

  it("works from the character when there is no code (and with other layouts' letters by position)", () => {
    const k = new HeldKeys();
    k.down({ key: "a" });
    expect(keysToMove(k).turn).toBe(-1);
    k.up({ key: "A" });
    expect(keysToMove(k).turn).toBe(0);
    k.down({ code: "KeyW", key: "z" }); // AZERTY's Z is where W is
    expect(keysToMove(k).forward).toBe(1);
  });

  it("both directions at once cancel; clear lets go of all", () => {
    const k = new HeldKeys();
    k.down({ code: "ArrowLeft", key: "ArrowLeft" });
    k.down({ code: "ArrowRight", key: "ArrowRight" });
    expect(keysToMove(k).turn).toBe(0);
    k.clear();
    expect(k.size).toBe(0);
  });
});
