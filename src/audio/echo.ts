/**
 * How much echo a whisper gets (GDD: Voice character). Pure maths.
 *
 * Every voice plays its dry take and, underneath, an echo-and-reverb take. Far voices have
 * more echo while their words stay intelligible; a voice on your shoulder is nearly dry and intimate but still has a tail; and as
 * Distress rises the whole space gets bigger and emptier. Because the echo always plays on past
 * the end of the words, a voice is never abrupt and gone.
 */
import type { Tuning } from "../state/StateModel";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export interface EchoLevels {
  /** Gain on the dry take (1 = untouched). */
  dry: number;
  /** Gain on the echo-and-reverb take. */
  wet: number;
  /** The echo share, 0–1, before the gains. */
  amount: number;
}

export function echoLevels(distance: number, distress: number, tuning: Tuning): EchoLevels {
  const v = tuning.voices;
  const far = clamp01((distance - 1) / v.echoFarDistance);
  const amount = clamp01(v.echoBase + v.echoFar * far + v.echoDistress * clamp01(distress / 100));
  return { dry: 1 - v.dryDuck * amount, wet: amount * v.wetGain, amount };
}
