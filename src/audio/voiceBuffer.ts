/** Remove recording padding from the spoken take, retaining breath at its edges. Echo keeps its authored tail. */
import type { Tuning } from "../state/StateModel";
export function prepareVoiceBuffer(ctx: Pick<BaseAudioContext, "createBuffer">, dry: AudioBuffer, wet: AudioBuffer | undefined, tuning: Tuning): { dry: AudioBuffer; wet: AudioBuffer | undefined } {
  const t = tuning.voices;
  const channels = Array.from({ length: dry.numberOfChannels }, (_, c) => dry.getChannelData(c));
  let peak = 0;
  for (const channel of channels) for (const v of channel) peak = Math.max(peak, Math.abs(v));
  if (peak === 0) return { dry, wet };
  const audible = (i: number) => channels.some(channel => Math.abs(channel[i]) >= peak * t.trimThreshold);
  let first = 0, last = dry.length - 1;
  while (first < last && !audible(first)) first++;
  while (last > first && !audible(last)) last--;
  first = Math.max(0, first - Math.round(t.trimLeadSeconds * dry.sampleRate));
  last = Math.min(dry.length, last + 1 + Math.round(t.trimTailSeconds * dry.sampleRate));
  const slice = (buffer: AudioBuffer, start: number, end: number) => {
    if (start === 0 && end === buffer.length) return buffer;
    const out = ctx.createBuffer(buffer.numberOfChannels, end-start, buffer.sampleRate);
    for (let c=0;c<buffer.numberOfChannels;c++) out.copyToChannel(buffer.getChannelData(c).subarray(start,end),c);
    return out;
  };
  const lead = first/dry.sampleRate;
  const spoken = slice(dry, first, last);
  const echo = wet ? slice(wet, Math.min(wet.length-1, Math.round(lead * wet.sampleRate)), wet.length) : undefined;
  // Normalise the speech itself, not its leading/trailing silence. Use the same
  // gain for both takes so the echo cannot drown out the words. Peak headroom and
  // a gain limit protect unusually quiet/noisy recordings without clipping.
  let energy = 0, samples = 0, combinedPeak = 0;
  for (let c=0;c<spoken.numberOfChannels;c++) for (const value of spoken.getChannelData(c)) {
    energy += value * value; samples++; combinedPeak = Math.max(combinedPeak,Math.abs(value));
  }
  if (echo) for (let c=0;c<echo.numberOfChannels;c++) for (const value of echo.getChannelData(c)) combinedPeak = Math.max(combinedPeak,Math.abs(value));
  const rms = Math.sqrt(energy / samples);
  const gain = Math.min(t.normaliseRms / rms,t.normalisePeak / combinedPeak,t.normaliseMaxGain);
  const amplify = (buffer: AudioBuffer) => {
    const output = ctx.createBuffer(buffer.numberOfChannels,buffer.length,buffer.sampleRate);
    for (let c=0;c<buffer.numberOfChannels;c++) output.copyToChannel(buffer.getChannelData(c).map(v => v * gain),c);
    return output;
  };
  return { dry: amplify(spoken), wet: echo ? amplify(echo) : undefined };
}
