import { expect, it, vi } from "vitest";
import { RecordedPlaylist } from "./RecordedPlaylist";
const flush = () => new Promise<void>(r => setTimeout(r, 0));
const sound = () => ({ volume: 0, play: vi.fn(), stop: vi.fn(), dispose: vi.fn() });
it("unavailable files permit synthesis and are not downloaded every frame", async () => {
  const load = vi.fn(async () => null);
  const p = new RecordedPlaylist(3, 2, load);
  p.update(0.1, 1); await flush();
  for (let i = 0; i < 300; i++) p.update(0.1, 1);
  expect(load).toHaveBeenCalledTimes(3);
  expect(p.fallback).toBe(true);
});
it("crossfades into another track and releases the old recording", async () => {
  const a = sound(), b = sound();
  const load = vi.fn().mockResolvedValueOnce({sound:a,duration:10}).mockResolvedValueOnce({sound:b,duration:10});
  const p = new RecordedPlaylist(2, 2, load);
  p.update(0.1, 0.5); await flush();
  p.update(8, 0.5); await flush();
  p.update(1, 0.5);
  expect(a.volume).toBeGreaterThan(0);
  expect(b.volume).toBeGreaterThan(0);
  expect(a.volume).toBeLessThanOrEqual(0.5);
  p.update(1.1, 0.5);
  expect(a.dispose).toHaveBeenCalledOnce();
  p.dispose(); expect(b.dispose).toHaveBeenCalledOnce();
});
it("a load completing after eject never starts playback", async () => {
  const s = sound();
  let resolve!: (v: {sound:typeof s;duration:number}) => void;
  const p = new RecordedPlaylist(1, 2, () => new Promise(r => { resolve = r; }));
  p.update(0.1, 1); p.dispose();
  resolve({sound:s,duration:10}); await flush();
  expect(s.play).not.toHaveBeenCalled();
  expect(s.dispose).toHaveBeenCalledOnce();
});
