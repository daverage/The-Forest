/**
 * Recorded sound effects (CC0, from OpenGameArt: see CREDITS.md and tools/make-ambience.py).
 * `public/audio/amb/manifest.json` names the files; anything missing keeps its synthesised
 * stand-in, so the experience always works.
 */
import { chooseFormat } from "./realVoices";

export interface AmbienceManifest {
  formats: string[];
  files: Record<string, string>;
}

/** Fetch and decode every file the manifest lists. Missing or broken files are skipped. */
export async function loadAmbience(ctx: BaseAudioContext, directoryUrl: string): Promise<Map<string, AudioBuffer>> {
  const found = new Map<string, AudioBuffer>();
  try {
    const res = await fetch(new URL("manifest.json", directoryUrl));
    if (!res.ok) return found;
    const manifest = (await res.json()) as AmbienceManifest;
    const canOgg = typeof document !== "undefined" && document.createElement("audio").canPlayType('audio/ogg; codecs="opus"') !== "";
    const format = chooseFormat(manifest.formats ?? [], canOgg);
    if (!format) return found;
    await Promise.all(
      Object.entries(manifest.files).map(async ([key, stem]) => {
        try {
          const r = await fetch(new URL(`${stem}.${format}`, directoryUrl));
          if (r.ok) found.set(key, await ctx.decodeAudioData(await r.arrayBuffer()));
        } catch {
          /* this sound keeps its synthesised stand-in */
        }
      }),
    );
  } catch {
    /* no manifest: everything stays synthesised */
  }
  return found;
}
