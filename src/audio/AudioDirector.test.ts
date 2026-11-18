// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { Camera } from "@babylonjs/core/Cameras/camera";
import { AudioDirector } from "./AudioDirector";
import { INTENSITY_PRESETS } from "../state/intensity";
import { VOICE_LINES } from "./voiceLines";
import tuning from "../state/tuning.json";
const fake = vi.hoisted(() => {
  const sound = () => ({ volume: 0, spatial: { position: { set: vi.fn() }, rolloffFactor: 0 }, play: vi.fn(), stop: vi.fn(), dispose: vi.fn(), setVolume: vi.fn() });
  return { sound, sounds: new Map<string, ReturnType<typeof sound>>(), buses: new Map<string, ReturnType<typeof sound>>(), options: new Map<string, Record<string, unknown>>(), previewGains: [] as Array<ReturnType<typeof vi.fn>> };
});
vi.mock("@babylonjs/core/AudioV2/webAudio/webAudioEngine", () => ({ CreateAudioEngineAsync: async () => ({
  unlockAsync: vi.fn(), listener: { attach: vi.fn() },
  createBusAsync: async (name: string) => { const b = fake.sound(); fake.buses.set(name,b); return b; },
  createSoundAsync: async (name: string, _buffer: unknown, options: Record<string,unknown>) => { fake.options.set(name,options); const s = fake.sound(); fake.sounds.set(name,s); return s; },
}) }));
vi.mock("./MusicDirector", async (importOriginal) => ({ ...await importOriginal<typeof import("./MusicDirector")>(), MusicDirector: class { init = vi.fn(); update = vi.fn(); stopAll = vi.fn(); } }));
vi.mock("./ambienceFiles", () => ({ loadAmbience: async () => new Map() }));
vi.mock("./realVoices", () => ({ loadRealVoices: async () => new Map(VOICE_LINES.flatMap(l => [false,true].map(wet => [`${l.id}:${wet ? 'wet' : 'dry'}`, {duration:30,numberOfChannels:1,length:3000,sampleRate:100,getChannelData:()=>new Float32Array(3000).fill(0.3)}])) ) }));
const live: AudioDirector[] = [];
const makeDirector = (...args: ConstructorParameters<typeof AudioDirector>) => {
  const director = new AudioDirector(...args);
  live.push(director);
  return director;
};
beforeEach(() => {
  fake.sounds.clear(); fake.buses.clear(); fake.previewGains.length=0;
  vi.stubGlobal("AudioContext", class {
    sampleRate = 100;
    currentTime = 0;
    destination = {channelCount:2,maxChannelCount:2};
    createBufferSource() { return {connect:vi.fn(),disconnect:vi.fn(),start:vi.fn(),stop:vi.fn(),buffer:null,onended:null}; }
    createGain() { const ramp=vi.fn(); fake.previewGains.push(ramp); return {connect:vi.fn(),disconnect:vi.fn(),gain:{value:0,setValueAtTime:vi.fn(),linearRampToValueAtTime:ramp,cancelScheduledValues:vi.fn()}}; }
    createBuffer(_channels: number, length: number, rate: number) {
      const samples=new Float32Array(length);
      return { duration:length/rate,length,sampleRate:rate,numberOfChannels:1,getChannelData:()=>samples,copyToChannel:(data:Float32Array)=>samples.set(data) };
    }
  });
});
afterEach(() => { for (const director of live.splice(0)) director.stopAll(); vi.unstubAllGlobals(); });
const here = { x:0,z:0,yaw:0 };
it("plays the first low-distress whisper at a usable gain instead of consuming it in the dread fade", async () => {
  const d = makeDirector(INTENSITY_PRESETS.standard,tuning,false,2);
  await d.init({} as Camera);
  let firstGain: number | undefined;
  for (let t=0;t<35;t+=0.1) {
    d.update(0.1,here,20);
    const played=[...fake.sounds].find(([key,s]) => key.endsWith('-dry') && s.play.mock.calls.length);
    if (played) { firstGain=played[1].volume * fake.buses.get('voices')!.volume; break; }
  }
  expect(firstGain).toBeDefined();
  expect(firstGain!).toBeGreaterThan(0.15);
});
it("a downgrade fades/stops both layers of retired voices even while paused", async () => {
  const d = makeDirector(INTENSITY_PRESETS.full,tuning,false,2);
  await d.init({} as Camera);
  for (let i=0;i<60;i++) d.update(1,here,100);
  const before = d.voices.emitters.slice();
  expect(before.length).toBeGreaterThan(2);
  d.setPaused(true);
  d.setIntensity(INTENSITY_PRESETS.gentle);
  const removed = before.filter(e => !d.voices.emitters.includes(e));
  expect(removed.length).toBeGreaterThan(0);
  for (const e of removed) for (const layer of ["dry","wet"]) {
    const s = fake.sounds.get(`${e.line.id}-${layer}`)!;
    expect(s.setVolume).toHaveBeenCalledWith(0,{duration:0.3});
    expect(s.stop).toHaveBeenCalledWith({waitTime:0.3});
  }
});
it("makeup and settings previews cannot exceed the Gentle bus ceiling", async () => {
  const d = makeDirector(INTENSITY_PRESETS.gentle,tuning,false,2);
  await d.init({} as Camera);
  const cap = 10 ** (-12/20);
  for (let i=0;i<60;i++) {
    d.update(1,here,100,{gains:{whispers:10,master:1}});
    expect(fake.buses.get('voices')!.volume).toBeLessThanOrEqual(cap);
  }
  d.setPaused(true);
  fake.buses.get('voices')!.setVolume.mockClear();
  d.preview('voices',1);
  expect(fake.previewGains.at(-1)!.mock.calls.every(([value]) => value <= cap)).toBe(true);
  expect(fake.buses.get('voices')!.setVolume).not.toHaveBeenCalled();
  d.stopPreview();
});
it("keeps an ordinary six-metre whisper intelligible rather than attenuating it into the bed", async () => {
  const d = makeDirector(INTENSITY_PRESETS.standard,tuning,false,2);
  await d.init({} as Camera);
  const options = fake.options.get(`${VOICE_LINES[0].id}-dry`)!;
  const reference = Number(options.spatialMinDistance);
  const rolloff = Number(options.spatialRolloffFactor);
  const attenuation = reference / (reference + rolloff * (6-reference));
  expect(attenuation).toBeGreaterThanOrEqual(0.75);
});

it("Explore creates no whispered voice sounds or guide chimes", async () => {
  const d = makeDirector(INTENSITY_PRESETS.standard,tuning,false,2);
  await d.init({} as Camera, { mode: "explore" });
  expect(d.realVoiceFiles).toBe(0);
  expect([...fake.sounds.keys()].some(name => name.startsWith("chime-") || name.endsWith("-dry") || name.endsWith("-wet"))).toBe(false);
});

it("the silent preview creates no playable sounds", async () => {
  const d = makeDirector(INTENSITY_PRESETS.standard,tuning,false,2);
  await d.init({} as Camera, { mode: "preview" });
  expect(fake.sounds.size).toBe(0);
});
