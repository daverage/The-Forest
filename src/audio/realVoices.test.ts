import { describe, expect, it } from "vitest";
import manifest from "../../public/audio/voices/manifest.json";
import lines from "./voiceLines.json";
import { chooseFormat, formatOrder, voiceFiles, type VoiceManifest } from "./realVoices";

// Vite lists the files that actually exist, so the test checks the manifest against the disk.
const onDisk = Object.keys(import.meta.glob("../../public/audio/voices/*.{ogg,mp4,m4a}", { query: "?url" })).map((p) => p.split("/").pop());

describe("voice files", () => {
  const m = manifest as VoiceManifest;

  it("tries the other format when the preferred one fails", () => {
    expect(formatOrder(["ogg", "mp4"], true)).toEqual(["ogg", "mp4"]);
    expect(formatOrder(["ogg", "mp4"], false)).toEqual(["mp4", "ogg"]);
    expect(formatOrder(["mp4"], true)).toEqual(["mp4"]);
    expect(formatOrder([], true)).toEqual([]);
  });

  it("prefers Opus in OGG, and falls back to AAC where OGG cannot play", () => {
    expect(chooseFormat(["ogg", "mp4"], true)).toBe("ogg");
    expect(chooseFormat(["ogg", "mp4"], false)).toBe("mp4");
    expect(chooseFormat(["ogg", "m4a"], false)).toBe("m4a");
    expect(chooseFormat(["ogg"], false)).toBe("ogg"); // better to try than to have none
    expect(chooseFormat([], true)).toBeNull();
  });

  it("lists a dry and a wet file for every line", () => {
    const files = voiceFiles(m, "ogg");
    expect(files).toHaveLength(Object.keys(m.lines).length * 2);
    expect(files.map((f) => f.key)).toContain("doubt-1-02:wet");
  });

  it("the generated set covers every line in the bank, in both formats, with no missing files", () => {
    for (const line of lines) expect(m.lines[line.id], line.id).toBeDefined();
    for (const format of m.formats) {
      for (const { file } of voiceFiles(m, format)) expect(onDisk, file).toContain(file);
    }
  });

  it("files follow the GDD naming: voice-<speaker>-<theme>-<intensity>-<nn>", () => {
    for (const id of Object.keys(m.lines)) expect(m.lines[id].dry).toMatch(/^voice-[a-z]-[a-z]+-[123]-\d\d$/);
  });
});
