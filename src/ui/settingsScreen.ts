import { mountScreen } from "./screen";
/**
 * The settings screen (GDD: Controls, platforms and accessibility). Opened from the title screen and from Pause.
 * Plain words only: "turning speed", "how wide the picture is", never "sensitivity" or "FOV". Changes apply at once
 * and are saved on the device. Interface copy says "the experience", never "the game".
 */
import { BRIGHTNESS_RANGE, DEFAULT_SETTINGS, saveSettings, type KeyValueStore, type Settings } from "./settings";

export interface SettingsHandlers {
  /** Called with the new settings after every change (the page applies them live). */
  onChange: (settings: Settings) => void;
  onClose: () => void;
  /** Called when a volume slider is let go, so the page can play a short sample (the experience is silent while Settings is open). */
  onPreview?: (kind: "voices" | "music" | "ambience" | "heartbeat") => void;
}

const slider = (id: string, label: string, min: number, max: number, step: number, value: number, hint = "") => `
  <label class="row" for="${id}"><span>${label}</span>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}" ${hint ? `aria-describedby="${id}-hint"` : ""} /></label>
  ${hint ? `<p class="small hint" id="${id}-hint">${hint}</p>` : ""}`;

const toggle = (id: string, label: string, checked: boolean, hint = "") => `
  <label class="row check" for="${id}"><input type="checkbox" id="${id}" ${checked ? "checked" : ""} ${hint ? `aria-describedby="${id}-hint"` : ""} /><span>${label}</span></label>
  ${hint ? `<p class="small hint" id="${id}-hint">${hint}</p>` : ""}`;

export function showSettings(root: HTMLElement, current: Settings, store: KeyValueStore | null, handlers: SettingsHandlers): void {
  const s: Settings = { ...current };
  const screen = document.createElement("section");
  screen.className = "panel settings";
  screen.setAttribute("aria-labelledby", "settings-title");
  screen.innerHTML = `
    <header class="page-heading"><p class="eyebrow">Make yourself comfortable</p><h1 id="settings-title">Settings</h1><p class="page-lead">Adjust the experience to suit you. Changes are saved on this device when storage is available.</p><button class="button-quiet" type="button" id="s-close-top">Back to where I was <span aria-hidden="true">↗</span></button></header>
    <section class="settings-group" aria-labelledby="sound-title"><h2 id="sound-title">Sound</h2><p class="small">${handlers.onPreview ? 'Changing a volume plays a short sample.' : 'Sound samples are available in Settings once the experience has started.'}</p>
    ${slider("s-voices", "Voices", 0, 1, 0.05, s.volumeVoices)}
    ${slider("s-music", "Music", 0, 1, 0.05, s.volumeMusic)}
    ${slider("s-ambience", "Surrounding sounds", 0, 1, 0.05, s.volumeAmbience)}
    ${slider("s-heart", "Heartbeat", 0, 1, 0.05, s.volumeHeartbeat)}
    ${toggle("s-mono", "Mono audio (same mix in both ears)", s.monoAudio, "Removes stereo separation. Turn on subtitles to read the voices and their direction.")}
    ${toggle("s-subtitles", "Show what the voices say, and where they are", s.subtitles, "Includes spoken words and their direction. Turn this on if you prefer to read or cannot hear the audio.")}
    </section><section class="settings-group" aria-labelledby="picture-title"><h2 id="picture-title">Picture</h2>
    <div class="calibrate" id="s-bright-sample" aria-hidden="true" style="filter: brightness(${s.brightness})">
      <svg viewBox="0 0 120 120" role="presentation"><path d="M60 8 L84 44 H72 L94 74 H78 L100 104 H66 V116 H54 V104 H20 L42 74 H26 L48 44 H36 Z" /></svg>
    </div>
    ${slider("s-bright", "Brightness", BRIGHTNESS_RANGE.min, BRIGHTNESS_RANGE.max, 0.05, s.brightness, "Move the slider until the tree in the dark box is only just visible.")}
    <label class="row" for="s-motion"><span>Reduce visual effects and movement</span>
      <select id="s-motion">
        <option value="system"${s.reduceMotion === "system" ? " selected" : ""}>Follow my device</option>
        <option value="on"${s.reduceMotion === "on" ? " selected" : ""}>On</option>
        <option value="off"${s.reduceMotion === "off" ? " selected" : ""}>Off</option>
      </select></label>
    <p class="small hint">On: removes blur, grain and static at the edges, and reduces movement in the scenery. Walking and some animation remain.</p>
    ${slider("s-fov", "How wide the picture is", 60, 90, 1, s.fieldOfView, "Wider shows more at the sides.")}
    </section><section class="settings-group" aria-labelledby="moving-title"><h2 id="moving-title">Moving</h2>
    ${slider("s-turn", "Turning speed", 0.5, 2, 0.05, s.turningSpeed)}
    ${toggle("s-assist", "Help me follow the animals", s.assistedFollow, "On: an animal counts as followed from a little further away. Off: you have to stay closer.")}
    </section><div class="actions page-actions">
      <button class="button-primary" type="button" id="s-done">Done</button>
      <button class="button-quiet" type="button" id="s-reset">Reset to default settings</button>
    </div>`;
  const page = mountScreen(root, screen, { name: "settings", keepHud: true, onClose: handlers.onClose });
  for (const range of screen.querySelectorAll<HTMLInputElement>('input[type="range"]')) {
    const output = document.createElement('output');
    output.htmlFor = range.id;
    output.className = 'slider-value';
    const show = () => {
      const value = Number(range.value);
      const text = range.max === '1' || range.id === 's-bright' ? `${Math.round(value * 100)}%` : range.id === 's-fov' ? `${value} degrees` : `${value.toFixed(2)} times`;
      output.textContent = text;
      range.setAttribute('aria-valuetext',text);
    };
    range.after(output); show(); range.addEventListener('input',show);
  }

  const apply = () => {
    saveSettings(store, s);
    handlers.onChange({ ...s });
  };
  const bindRange = (id: string, set: (v: number) => void) => {
    screen.querySelector<HTMLInputElement>(`#${id}`)!.addEventListener("input", (e) => {
      set(Number((e.target as HTMLInputElement).value));
      apply();
    });
  };
  const bindCheck = (id: string, set: (v: boolean) => void) => {
    screen.querySelector<HTMLInputElement>(`#${id}`)!.addEventListener("change", (e) => {
      set((e.target as HTMLInputElement).checked);
      apply();
    });
  };
  bindRange("s-voices", (v) => (s.volumeVoices = v));
  bindRange("s-music", (v) => (s.volumeMusic = v));
  bindRange("s-ambience", (v) => (s.volumeAmbience = v));
  bindRange("s-heart", (v) => (s.volumeHeartbeat = v));
  for (const [id, kind] of [["s-voices", "voices"], ["s-music", "music"], ["s-ambience", "ambience"], ["s-heart", "heartbeat"]] as const) {
    screen.querySelector(`#${id}`)!.addEventListener("change", () => handlers.onPreview?.(kind));
  }
  bindRange("s-bright", (v) => {
    s.brightness = v;
    screen.querySelector<HTMLElement>("#s-bright-sample")!.style.filter = `brightness(${v})`;
  });
  bindRange("s-fov", (v) => (s.fieldOfView = Math.round(v)));
  bindRange("s-turn", (v) => (s.turningSpeed = v));
  bindCheck("s-mono", (v) => (s.monoAudio = v));
  bindCheck("s-subtitles", (v) => (s.subtitles = v));
  bindCheck("s-assist", (v) => (s.assistedFollow = v));
  screen.querySelector<HTMLSelectElement>("#s-motion")!.addEventListener("change", (e) => {
    s.reduceMotion = (e.target as HTMLSelectElement).value as Settings["reduceMotion"];
    apply();
  });
  screen.querySelector("#s-reset")!.addEventListener("click", () => {
    Object.assign(s, DEFAULT_SETTINGS);
    apply();
    page.dispose();
    showSettings(root, s, store, handlers);
  });
  for (const close of screen.querySelectorAll("#s-done, #s-close-top")) close.addEventListener("click", () => page.close());
}
