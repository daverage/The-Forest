import { describe, expect, it } from "vitest";
import { analyticsAllowed, bucketMinutes, toPayload, track, type AnalyticsEvent } from "./analytics";

describe("analytics: counts only", () => {
  it("rounds time to whole minutes and caps it", () => {
    expect(bucketMinutes(0)).toBe(0);
    expect(bucketMinutes(89)).toBe(1);
    expect(bucketMinutes(271)).toBe(5);
    expect(bucketMinutes(99999)).toBe(30);
    expect(bucketMinutes(-5)).toBe(0);
    expect(bucketMinutes(Number.NaN)).toBe(0);
  });

  it("sends only the allowed fields, even if more are smuggled in", () => {
    const sneaky = { event: "started", intensity: "standard", userId: "abc", ip: "1.2.3.4", userAgent: "x", at: 123 } as unknown as AnalyticsEvent;
    expect(JSON.parse(toPayload(sneaky))).toEqual({ event: "started", intensity: "standard" });
    expect(JSON.parse(toPayload({ event: "ejected", intensity: "full", phase: "forest", minutes: 2.2 }))).toEqual({ event: "ejected", intensity: "full", phase: "forest", minutes: 2 });
    expect(JSON.parse(toPayload({ event: "finished", intensity: "gentle", minutes: 5.4 }))).toEqual({ event: "finished", intensity: "gentle", minutes: 5 });
  });

  it("is off with no address, off for a non-secure address, and off when Do Not Track is on", () => {
    expect(analyticsAllowed({ endpoint: undefined, doNotTrack: null })).toBe(false);
    expect(analyticsAllowed({ endpoint: "", doNotTrack: null })).toBe(false);
    expect(analyticsAllowed({ endpoint: "http://example.org/c", doNotTrack: null })).toBe(false);
    expect(analyticsAllowed({ endpoint: "https://example.org/c", doNotTrack: "1" })).toBe(false);
    expect(analyticsAllowed({ endpoint: "https://example.org/c", doNotTrack: "yes" })).toBe(false);
    expect(analyticsAllowed({ endpoint: "https://example.org/c", doNotTrack: null })).toBe(true);
    expect(analyticsAllowed({ endpoint: "https://example.org/c", doNotTrack: "0" })).toBe(true);
  });

  it("sends nothing when not allowed, and never throws when sending fails", () => {
    const sent: string[] = [];
    const ev: AnalyticsEvent = { event: "started", intensity: "gentle" };
    expect(track({ endpoint: undefined, doNotTrack: null, send: (_u, b) => void sent.push(b) }, ev)).toBe(false);
    expect(sent).toHaveLength(0);
    expect(track({ endpoint: "https://example.org/c", doNotTrack: null, send: (_u, b) => void sent.push(b) }, ev)).toBe(true);
    expect(sent).toHaveLength(1);
    expect(track({ endpoint: "https://example.org/c", doNotTrack: null, send: () => { throw new Error("offline"); } }, ev)).toBe(false);
  });
});
