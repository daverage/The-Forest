/**
 * The Custom intensity sliders (GDD: Intensity settings → Custom). One slider per dial, in plain words, so someone can
 * keep the voices and turn the heartbeat right down. Every slider's range stops at Full (see CUSTOM_RANGES), so Custom
 * is never harsher than Full. Used on the title screen and in Pause.
 */
import { CUSTOM_RANGES, type CustomIntensity } from "../state/intensity";

type Key = keyof typeof CUSTOM_RANGES;

const ROWS: Array<{ key: Key; label: string; show: (v: number) => string }> = [
  { key: "maxVoices", label: "How many voices at once", show: (v) => `${v}` },
  { key: "voiceCeilingDb", label: "How loud the voices can get", show: (v) => (v >= 0 ? "as loud as it goes" : `${Math.abs(v)} dB quieter`) },
  { key: "maxHeartbeatBpm", label: "How fast the heartbeat gets", show: (v) => `${v} beats a minute` },
  { key: "maxBlur", label: "How blurred your vision gets", show: (v) => `${Math.round((v / 0.6) * 100)}%` },
  { key: "maxStatic", label: "Static at the edges of the screen", show: (v) => (v === 0 ? "none" : `${Math.round((v / 0.4) * 100)}%`) },
  { key: "rhymeDistortion", label: "How twisted the nursery rhyme gets", show: (v) => `${Math.round(v * 100)}%` },
  { key: "escalationSpeed", label: "How quickly it builds", show: (v) => `${v.toFixed(2)} times` },
];

const LEVELS: Array<{ value: 1 | 2 | 3; text: string }> = [
  { value: 1, text: "Mildest: doubt and “what if”" },
  { value: 2, text: "Adds worth, rejection and guilt" },
  { value: 3, text: "All of them, including panic and hopelessness" },
];

export function buildCustomPanel(initial: CustomIntensity, onChange: (c: CustomIntensity) => void): HTMLElement {
  const values: CustomIntensity = { ...initial };
  const box = document.createElement("div");
  box.className = "custom-panel";
  const name = `voice-level-${Math.random().toString(36).slice(2, 7)}`;
  box.innerHTML = `
    <fieldset class="custom-levels"><legend>Which voice lines</legend>
      ${LEVELS.map((l) => `<label><input type="radio" name="${name}" value="${l.value}" ${values.voiceLevel === l.value ? "checked" : ""} /><span>${l.text}</span></label>`).join("")}
    </fieldset>
    ${ROWS.map((r) => {
      const range = CUSTOM_RANGES[r.key];
      return `<label class="custom-row"><span class="custom-label">${r.label}: <output data-out="${r.key}">${r.show(values[r.key])}</output></span>
        <input type="range" data-key="${r.key}" min="${range.min}" max="${range.max}" step="${range.step}" value="${values[r.key]}" /></label>`;
    }).join("")}`;
  for (const input of box.querySelectorAll<HTMLInputElement>('input[type="range"]')) {
    const initialKey = input.dataset.key as Key;
    input.setAttribute('aria-valuetext', ROWS.find(r => r.key === initialKey)!.show(values[initialKey]));
    input.addEventListener("input", () => {
      const key = input.dataset.key as Key;
      values[key] = Number(input.value);
      box.querySelector<HTMLOutputElement>(`output[data-out="${key}"]`)!.textContent = ROWS.find((r) => r.key === key)!.show(values[key]);
      input.setAttribute('aria-valuetext', ROWS.find(r => r.key === key)!.show(values[key]));
      onChange({ ...values });
    });
  }
  for (const radio of box.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)) {
    radio.addEventListener("change", () => {
      values.voiceLevel = Number(radio.value) as 1 | 2 | 3;
      onChange({ ...values });
    });
  }
  return box;
}
