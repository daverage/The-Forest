/**
 * Placeholder guide chime: three soft sine partials with a gentle attack and a
 * long decay, a soft rounded tone with a slow swell, not a bell (a strike and inharmonic partials sounded like a loud bell). Pure DSP, tested in Node.
 */
export function synthChime(sampleRate: number, baseHz = 880): Float32Array {
  const seconds = 3.2;
  const n = Math.floor(seconds * sampleRate);
  const out = new Float32Array(n);
  const partials: Array<[number, number, number]> = [
    [1, 1, 1.8],
    [2, 0.22, 1.0],
    [3, 0.06, 0.6],
  ];
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const attack = Math.min(1, t / 0.3);
    let v = 0;
    for (const [ratio, amp, decay] of partials) v += Math.sin(2 * Math.PI * baseHz * ratio * t) * amp * Math.exp(-t / decay);
    out[i] = v * attack * 0.3;
  }
  return out;
}
