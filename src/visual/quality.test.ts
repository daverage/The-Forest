import { expect, it } from "vitest";
import { QualityGovernor } from "./quality";
import tuning from "../state/tuning.json";

it("drops detail after sustained slow rendering and never below its supported tiers", () => {
  const q = new QualityGovernor(tuning);
  for (let i = 0; i < 60 * 15; i++) q.update(1 / 60);
  expect(q.level).toBe(0);
  for (let i = 0; i < 12 * 6; i++) q.update(1 / 12);
  expect(q.level).toBe(1);
  for (let i = 0; i < 12 * 20; i++) q.update(1 / 12);
  expect(q.level).toBe(2);
});

it("ignores invalid samples rather than poisoning subsequent performance measurements", () => {
  const q = new QualityGovernor(tuning);
  for (const dt of [0, -1, Infinity, NaN]) q.update(dt);
  for (let i = 0; i < 12 * 6; i++) q.update(1 / 12);
  expect(q.level).toBe(1);
});
