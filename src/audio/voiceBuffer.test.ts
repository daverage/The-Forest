import { expect, it } from "vitest";
import { prepareVoiceBuffer } from "./voiceBuffer";
import tuning from "../state/tuning.json";
function buffer(length: number, sampleRate = 1000): AudioBuffer {
  const channel = new Float32Array(length);
  return { length, sampleRate, duration: length/sampleRate, numberOfChannels:1,
    getChannelData: () => channel,
    copyToChannel: (data: Float32Array) => channel.set(data),
    copyFromChannel: (data: Float32Array) => data.set(channel.subarray(0,data.length)),
  } as AudioBuffer;
}
const ctx = { createBuffer: (_channels: number, length: number, rate: number) => buffer(length, rate) };
it("schedules speech without the recording's half-second padding and preserves the echo timing/tail", () => {
  const dry=buffer(2000),wet=buffer(6500);
  dry.getChannelData(0).fill(0.4,500,1500);
  wet.getChannelData(0).fill(0.2,610,6000);
  const ready = prepareVoiceBuffer(ctx,dry,wet,tuning);
  expect(ready.dry.duration).toBeCloseTo(1.11,2);
  expect(ready.wet!.duration).toBeCloseTo(6.03,2);
  expect(Array.from(ready.wet!.getChannelData(0)).findIndex(x => x>0)).toBe(140);
});
it("leaves an empty recording alone", () => {
  const b=buffer(1000);
  expect(prepareVoiceBuffer(ctx,b,undefined,tuning).dry).toBe(b);
});
it("raises quiet speech to the target RMS while keeping the echo balance and peak headroom", () => {
  const dry=buffer(1000),wet=buffer(2000);
  dry.getChannelData(0).fill(0.04);wet.getChannelData(0).fill(0.02);
  const ready=prepareVoiceBuffer(ctx,dry,wet,tuning);
  expect(ready.dry.getChannelData(0)[100]).toBeCloseTo(tuning.voices.normaliseRms,5);
  expect(ready.wet!.getChannelData(0)[100]/ready.dry.getChannelData(0)[100]).toBeCloseTo(0.5);
  expect(dry.getChannelData(0)[100]).toBeCloseTo(0.04); // source assets stay untouched
});
it("limits gain using peaks in either layer rather than clipping a loud transient", () => {
  const dry=buffer(1000),wet=buffer(2000);
  dry.getChannelData(0).fill(0.04);wet.getChannelData(0)[100]=0.8;
  const ready=prepareVoiceBuffer(ctx,dry,wet,tuning);
  expect(ready.wet!.getChannelData(0)[100]).toBeCloseTo(tuning.voices.normalisePeak,5);
});
