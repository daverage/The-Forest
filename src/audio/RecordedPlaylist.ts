/** A bounded, lazy playlist: at most two recordings decoded, failures tried once, synthesis remains available. */
export interface PlaylistSound {
  volume: number;
  play: () => void;
  stop: () => void;
  dispose: () => void;
}
export class RecordedPlaylist {
  private clock = 0;
  private next = 0;
  private loading = false;
  private disposed = false;
  private readonly failed = new Set<number>();
  private active: Array<{ sound: PlaylistSound; start: number; duration: number }> = [];
  constructor(private readonly count: number, private readonly fadeSeconds: number,
    private readonly load: (index: number) => Promise<{ sound: PlaylistSound; duration: number } | null>) {}

  get fallback(): boolean { return !this.loading && this.active.length === 0 && this.failed.size >= this.count; }

  update(dt: number, level: number): void {
    if (this.disposed) return;
    this.clock += dt;
    this.active = this.active.filter(track => {
      const age = this.clock - track.start;
      if (age >= track.duration) { track.sound.stop(); track.sound.dispose(); return false; }
      const fade = Math.min(this.fadeSeconds, track.duration / 3);
      const envelope = Math.min(1, age / fade, (track.duration - age) / fade);
      track.sound.volume = level * Math.sin(Math.max(0, envelope) * Math.PI / 2);
      return true;
    });
    const last = this.active.at(-1);
    if (level > 0 && !this.loading && this.failed.size < this.count && (!last || this.clock - last.start >= last.duration - this.fadeSeconds)) {
      this.loading = true;
      void this.loadNext();
    }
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
        track.sound.volume = 0;
        track.sound.play();
        this.active.push({ ...track, start: this.clock });
        return;
      }
    } finally { this.loading = false; }
  }
  dispose(): void {
    this.disposed = true;
    for (const track of this.active) { track.sound.stop(); track.sound.dispose(); }
    this.active = [];
  }
}
