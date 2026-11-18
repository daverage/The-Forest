/**
 * Recorded (or generated) voice files, with the synthesised whispers as a fallback.
 * `public/audio/voices/manifest.json` lists which lines have audio files; any line that is
 * missing from it, or whose file fails to load, simply keeps its synthesised whisper, so
 * recordings can be added a few at a time and the experience always works.
 * (Placeholder files come from tools/make-whispers.py; real recordings follow the same
 * naming and manifest. See docs/voice-recording-kit.md.)
 */
export interface VoiceManifest {
  formats: string[];
  lines: Record<string, { dry: string; wet: string }>;
}

/** Opus in OGG where the browser can play it, else the AAC fallback in an audio-only MP4 (older iOS Safari). */
export function chooseFormat(formats: readonly string[], canPlayOgg: boolean): string | null {
  if (canPlayOgg && formats.includes("ogg")) return "ogg";
  const aac = formats.find((f) => f === "mp4" || f === "m4a");
  if (aac) return aac;
  return formats.includes("ogg") ? "ogg" : null;
}

/**
 * Fetch and decode one audio file. Some static hosts (the preview host among them) do not serve audio files in a way the
 * browser can use, so a base64 text copy (`<file>.b64.txt`, written by tools/package-artifact.mjs) is tried if the file itself fails.
 */
export async function decodeAudioFile(ctx: BaseAudioContext, url: URL, signal?: AbortSignal): Promise<AudioBuffer | null> {
  if (signal?.aborted) return null;
  try {
    const r = await fetch(url, { signal });
    if (r.ok) return await ctx.decodeAudioData(await r.arrayBuffer());
  } catch {
    /* try the base64 copy */
  }
  if (signal?.aborted) return null;
  try {
    const r = await fetch(`${url.href}.b64.txt`, { signal });
    if (!r.ok) return null;
    const bin = atob((await r.text()).trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return await ctx.decodeAudioData(bytes.buffer);
  } catch {
    return null;
  }
}

/** Every file the manifest names, keyed `<lineId>:dry` / `<lineId>:wet`. */
export function voiceFiles(manifest: VoiceManifest, format: string): Array<{ key: string; file: string }> {
  const out: Array<{ key: string; file: string }> = [];
  for (const [id, v] of Object.entries(manifest.lines)) {
    out.push({ key: `${id}:dry`, file: `${v.dry}.${format}` });
    out.push({ key: `${id}:wet`, file: `${v.wet}.${format}` });
  }
  return out;
}

/** The formats to try, best first: the chosen one, then the other (so a browser that claims OGG but can't decode it still gets the MP4). */
export function formatOrder(formats: readonly string[], canPlayOgg: boolean): string[] {
  const first = chooseFormat(formats, canPlayOgg);
  if (!first) return [];
  const aac = formats.find((f) => f === "mp4" || f === "m4a");
  const order = [first];
  for (const f of ["ogg", aac]) if (f && formats.includes(f) && !order.includes(f)) order.push(f);
  return order;
}

/**
 * Fetch and decode the listed files, a few at a time. A file that is missing or won't decode in the preferred
 * format is tried in the other one; only if both fail does that line keep its synthesised whisper.
 */
export async function loadRealVoices(ctx: BaseAudioContext, directoryUrl: string, progress: (completed: number, total: number) => void = () => {}, wanted: (lineId: string) => boolean = () => true, signal?: AbortSignal): Promise<Map<string, AudioBuffer>> {
  const found = new Map<string, AudioBuffer>();
  try {
    if (signal?.aborted) return found;
    const res = await fetch(new URL("manifest.json", directoryUrl), { signal });
    if (!res.ok) return found;
    const manifest = (await res.json()) as VoiceManifest;
    const canOgg = typeof document !== "undefined" && document.createElement("audio").canPlayType('audio/ogg; codecs="opus"') !== "";
    const order = formatOrder(manifest.formats ?? [], canOgg);
    if (order.length === 0) return found;
    const queue = voiceFiles(manifest, order[0]).filter(item => wanted(item.key.split(":")[0])).map((item) => ({ key: item.key, id: item.file.slice(0, item.file.lastIndexOf(".")) }));
    const total = queue.length;
    let completed = 0;
    progress(completed, total);
    const worker = async () => {
      for (let item = queue.shift(); item; item = queue.shift()) {
        if (signal?.aborted) return;
        for (const format of order) {
          if (signal?.aborted) return;
          const buffer = await decodeAudioFile(ctx, new URL(`${item.id}.${format}`, directoryUrl), signal);
          if (buffer) {
            found.set(item.key, buffer);
            break;
          }
        }
        progress(++completed, total);
      }
    };
    await Promise.all(Array.from({ length: 6 }, worker));
  } catch {
    /* no manifest: everything stays synthesised */
  }
  return found;
}
