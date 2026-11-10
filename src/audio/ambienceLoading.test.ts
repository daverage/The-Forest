// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from "vitest";
import { loadAmbience } from "./ambienceFiles";
import { decodeAudioFile } from "./realVoices";
vi.mock("./realVoices", async original => ({ ...await original<typeof import('./realVoices')>(), decodeAudioFile: vi.fn() }));
afterEach(() => { vi.unstubAllGlobals(); vi.clearAllMocks(); });
it("does not fetch effects whose generation rights are still unconfirmed", async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ok:true,json:async () => ({enabled:false,formats:['ogg','mp4'],files:{wind:'wind'}})})));
  expect((await loadAmbience({} as BaseAudioContext, 'https://example.test/audio/')).size).toBe(0);
  expect(decodeAudioFile).not.toHaveBeenCalled();
});
it("falls back to the alternate codec for a recorded effect", async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ok:true,json:async () => ({enabled:true,formats:['ogg','mp4'],files:{wind:'wind'}})})));
  const buffer = {duration:57} as AudioBuffer;
  vi.mocked(decodeAudioFile).mockResolvedValueOnce(null).mockResolvedValueOnce(buffer);
  expect((await loadAmbience({} as BaseAudioContext, 'https://example.test/audio/')).get('wind')).toBe(buffer);
  expect(decodeAudioFile).toHaveBeenCalledTimes(2);
});
