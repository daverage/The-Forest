import { expect, it } from "vitest";
import { recordingGain } from "./levels";
import tuning from "../state/tuning.json";

it("brings the measured -19.89 LUFS track down to the -23 LUFS playlist level", () => {
  const gain = recordingGain("audio/music/good-times", tuning.atmosphere.trackGainDb);
  expect(-19.89 + 20 * Math.log10(gain)).toBeCloseTo(-23, 2);
  expect(recordingGain("audio/supplied/calm-1", tuning.atmosphere.trackGainDb)).toBe(1);
});

it("invalid corrections and positive gains cannot amplify a recording", () => {
  expect(recordingGain("missing", {})).toBe(1);
  expect(recordingGain("track", { track: NaN })).toBe(1);
  expect(recordingGain("track", { track: 8 })).toBe(1);
});
