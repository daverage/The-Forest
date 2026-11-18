/** A bounded, lazy playlist: at most two recordings decoded, failures tried once, synthesis remains available. */
export interface PlaylistSound {
  volume: number;
  play: () => void;
  stop: () => void;
  dispose: () => void;
}
export interface PlaylistRecording { sound: PlaylistSound; duration: number; gain?: number }
export class RecordedPlaylist {
  private clock = 0;
  private next = 0;
  private loading = false;
  private disposed = false;
  private prepared: PlaylistRecording | null = null;
  private readonly failed = new Set<number>();
  private active: Array<PlaylistRecording & { start: number }> = [];
  constructor(private readonly count: number, private readonly fadeSeconds: number,
    private readonly load: (index: number) => Promise<PlaylistRecording | null>, start = 0, private readonly preloadSeconds = 0, private readonly audioClock?: () => number) {
    this.next = Math.max(0, Math.floor(start)) % Math.max(1, count);
  }

  get fallback(): boolean { return !this.loading && this.active.length === 0 && this.failed.size >= this.count; }

  update(dt: number, level: number): void {
    if (this.disposed) return;
    this.clock = this.audioClock ? this.audioClock() : this.clock + dt;
    this.startPrepared();
    this.active = this.active.filter(track => {
      const age = this.clock - track.start;
      if (age >= track.duration) { track.sound.stop(); track.sound.dispose(); return false; }
      const fade = Math.min(this.fadeSeconds, track.duration / 3);
      const envelope = Math.min(1, age / fade, (track.duration - age) / fade);
      track.sound.volume = level * (track.gain ?? 1) * Math.sin(Math.max(0, envelope) * Math.PI / 2);
      return true;
    });
    const last = this.active.at(-1);
    if (level > 0 && !this.loading && !this.prepared && this.active.length < 2 && this.failed.size < this.count && (!last || this.clock - last.start >= last.duration - Math.min(this.fadeSeconds, last.duration / 3) - this.preloadSeconds)) {
      this.loading = true;
      void this.loadNext();
    }
  }
  private startPrepared(): void {
    const last = this.active.at(-1);
    if (!this.prepared || (last && this.clock - last.start < last.duration - Math.min(this.fadeSeconds, last.duration / 3))) return;
    const track = this.prepared;
    this.prepared = null;
    track.sound.volume = 0;
    track.sound.play();
    this.active.push({ ...track, start: this.audioClock ? this.audioClock() : this.clock });
  }
  private async loadNext(): Promise<void> {
    try {
      while (!this.disposed && this.failed.size < this.count) {
        const index = this.next++ % this.count;
        if (this.failed.has(index)) continue;
        let track = null;
        try { track = await this.load(index); } catch { /* try the remaining recordings */ }
        if (!track) { this.failed.add(index); continue; }
        if (this.disposed) { track.sound.dispose(); return; }
        this.prepared = track;
        this.startPrepared();
        return;
      }
    } finally { this.loading = false; }
  }
  dispose(): void {
    this.disposed = true;
    this.prepared?.sound.dispose();
    this.prepared = null;
    for (const track of this.active) { track.sound.stop(); track.sound.dispose(); }
    this.active = [];
  }
}
