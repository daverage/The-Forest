import { describe, expect, it } from "vitest";
import manifest from "../../public/audio/amb/manifest.json";
import sources from "../../tools/ambience-sources.json";
import type { AmbienceManifest } from "./ambienceFiles";

const onDisk = Object.keys(import.meta.glob("../../public/audio/amb/*.{ogg,mp4}", { query: "?url" })).map((p) => p.split("/").pop());

describe("recorded sound effects", () => {
  const m = manifest as AmbienceManifest;

  it("every file in the manifest exists in both formats", () => {
    for (const format of m.formats) for (const stem of Object.values(m.files)) expect(onDisk, `${stem}.${format}`).toContain(`${stem}.${format}`);
  });

  it("covers the heartbeat pair, a creak, wind and the night forest", () => {
    for (const key of ["heartbeat-dry", "heartbeat-muffled", "creak", "wind", "forest-night"]) expect(m.files[key], key).toBeDefined();
  });

  it("every source is CC0 and has a page, a title and an author (so CREDITS.md can be complete)", () => {
    for (const s of sources.sources) {
      expect(s.licence, s.title).toBe("CC0");
      expect(s.page, s.title).toMatch(/^https:\/\/opengameart\.org\//);
      expect(s.author.length, s.title).toBeGreaterThan(0);
    }
  });
});
