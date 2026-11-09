/**
 * Placeholder guide chime: three soft sine partials with a gentle attack and a
 * long decay, like a small bell heard through fog. Pure DSP, tested in Node.
 */
export function synthChime(sampleRate: number, baseHz = 880): Float32Array {
  const seconds = 2.8;
  const n = Math.floor(seconds * sampleRate);
  const out = new Float32Array(n);
  const partials: Array<[number, number, number]> = [
    [1, 1, 1.6],
    [1.5, 0.5, 1.1],
    [2.01, 0.3, 0.7],
  ];
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.04);
    let v = 0;
    for (const [ratio, amp, decay] of partials) v += Math.sin(2 * Math.PI * baseHz * ratio * t) * amp * Math.exp(-t / decay);
    out[i] = v * attack * 0.3;
  }
  return out;
}
