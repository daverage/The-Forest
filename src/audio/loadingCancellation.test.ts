import { afterEach, expect, it, vi } from "vitest";
import { decodeAudioFile, loadRealVoices } from "./realVoices";

afterEach(() => vi.unstubAllGlobals());

it("leaving during a download does not trigger another format or base64 download", async () => {
  const abort = new AbortController();
  const fetcher = vi.fn(async () => { abort.abort(); throw new DOMException("cancelled", "AbortError"); });
  vi.stubGlobal("fetch", fetcher);
  const context = { decodeAudioData: vi.fn() } as unknown as BaseAudioContext;
  expect(await decodeAudioFile(context, new URL("https://example.test/voice.ogg"), abort.signal)).toBeNull();
  expect(fetcher).toHaveBeenCalledOnce();
  expect(context.decodeAudioData).not.toHaveBeenCalled();
});

it("progress counts only the requested startup voices, leaving later phrases for background loading", async () => {
  const fetcher = vi.fn(async (url: URL | string) => String(url).endsWith("manifest.json")
    ? Response.json({ formats: ["ogg"], lines: { early: { dry: "early-dry", wet: "early-wet" }, later: { dry: "later-dry", wet: "later-wet" } } })
    : new Response(new Uint8Array([1])));
  vi.stubGlobal("fetch", fetcher);
  const context = { decodeAudioData: vi.fn(async () => ({})) } as unknown as BaseAudioContext;
  const progress = vi.fn();
  const loaded = await loadRealVoices(context, "https://example.test/", progress, id => id === "early");
  expect([...loaded.keys()].sort()).toEqual(["early:dry", "early:wet"]);
  expect(fetcher.mock.calls.some(([url]) => String(url).includes("later-"))).toBe(false);
  expect(progress.mock.calls).toEqual([[0, 2], [1, 2], [2, 2]]);
});
