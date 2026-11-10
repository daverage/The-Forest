import { mountScreen } from "./ui/screen";
/**
 * Engine boot, scene creation and the game loop (GDD: Architecture).
 * Systems live in their own folders (player/, audio/, visual/, world/); this
 * file only wires them together.
 */
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import type { FreeCameraMouseInput } from "@babylonjs/core/Cameras/Inputs/freeCameraMouseInput";

import { enterEdge, restoreJourney } from "./world/journey";
import { StateModel, type GuideId } from "./state/StateModel";
import tuning from "./state/tuning.json";
import { capForPlatform, settingsFor, type CustomIntensity, type IntensityName, type Platform } from "./state/intensity";
import { loadCustom, saveCustom } from "./ui/customStore";
import { AudioDirector } from "./audio/AudioDirector";
import type { Listener } from "./audio/VoiceDirector";
import { GazeChecker } from "./player/gaze";
import { InputSources } from "./player/input";
import { stepPlayer } from "./player/controller";
import { Stamina } from "./player/stamina";
import { GuideDirector, GUIDE_ORDER } from "./guides/GuideDirector";
import { GuideModel } from "./guides/GuideModel";
import { PulseSync } from "./guides/pulse";
import { Beacon } from "./guides/beacon";
import { PostFX } from "./visual/PostFX";
import { QualityGovernor } from "./visual/quality";
import { blurTarget, vignetteTarget, smooth } from "./visual/blur";
import { treesAround, flowersForTile, resolveTrunks, steerAround, tileOf, type Flower, type Tree, type TileConfig } from "./world/tiles";
import { coverForTile, grassForTile, type Cover, type Tuft } from "./world/scatter";
import { Scenery } from "./visual/scenery";
import { strideMetres } from "./audio/synth/footsteps";
import { EdgeStatic, staticAmount } from "./visual/edgeStatic";
import { along, fieldMix, horizonTrees, inField, keepFraction, thinTrees, type EdgeLine } from "./world/edge";
import { visualParams } from "./visual/VisualDirector";
import { createHud } from "./ui/hud";
import { watchOrientation } from "./ui/orientation";
import type { DevParams } from "./ui/devPanel";
import { showTitle, type BeginOptions } from "./ui/title";
import { showCredits } from "./ui/credits";
import { showIntro } from "./ui/intro";
import { PresenceDirector } from "./audio/presence";
import { createAnxietyEnd } from "./ui/anxietyEnd";
import { createRng } from "./audio/rng";
import { PresenceFigure } from "./visual/PresenceFigure";
import { showSettings } from "./ui/settingsScreen";
import { loadSettings, mixMultipliers, motionReduced, type KeyValueStore, type Settings } from "./ui/settings";
import { clearProgress, loadProgress, resumable, saveProgress } from "./ui/save";
import { showAftercare } from "./ui/aftercare";
import { track, type AnalyticsEvent } from "./ui/analytics";
import { describeDirection } from "./audio/direction";

const canvas = document.getElementById("scene") as HTMLCanvasElement;
// The information pages also work when WebGL is unavailable.
let engine: Engine;

const tileCfg: TileConfig = {
  tileSize: tuning.world.tileSize,
  treesPerTile: tuning.world.treesPerTile,
  clearingRadius: 3,
  minSpacing: tuning.world.treeSpacing,
};

function createForest() {
  const scene = new Scene(engine);
  scene.fogMode = Scene.FOGMODE_EXP2;

  const camera = new UniversalCamera("player", new Vector3(0, 1.7, 0), scene);
  camera.fov = (70 * Math.PI) / 180;
  camera.minZ = 0.1;
  camera.maxZ = 200;
  // We do movement ourselves (player/controller.ts): remove the camera's own
  // keyboard and touch inputs. Mouse drag-to-look stays for desktop, cursor visible.
  camera.inputs.removeByType("FreeCameraKeyboardMoveInput");
  camera.inputs.removeByType("FreeCameraTouchInput");
  camera.inputs.removeByType("FreeCameraGamepadInput");
  const mouse = camera.inputs.attached.mouse as FreeCameraMouseInput;
  mouse.touchEnabled = false;
  mouse.angularSensibility = 2500;
  camera.attachControl(canvas, true);

  const light = new HemisphericLight("sky", new Vector3(0, 1, 0), scene);
  light.groundColor = new Color3(0.5, 0.55, 0.6);

  const scenery = new Scenery(scene, tuning);
  void scenery.loadTextures(new URL("textures/", document.baseURI).href);

  return { scene, camera, light, scenery };
}

/** Browser storage if it is there and allowed (it can throw in private windows), else nothing: every use copes with null. */
function safeStorage(): (KeyValueStore & { removeItem: (k: string) => void }) | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
const storage = safeStorage();
let settings: Settings = loadSettings(storage);
/** The player's own intensity dials (used when they choose Custom). */
let custom: CustomIntensity = loadCustom(storage);

/** Counts only (see ui/analytics.ts): off unless VITE_ANALYTICS_URL is set, and never if Do Not Track is on. */
function count(e: AnalyticsEvent): void {
  track(
    {
      endpoint: import.meta.env.VITE_ANALYTICS_URL as string | undefined,
      doNotTrack: navigator.doNotTrack,
      send: (url, body) => void navigator.sendBeacon(url, body),
    },
    e,
  );
}

let startupVersion = 0;

async function start(options: BeginOptions): Promise<void> {
  const ui = document.getElementById("ui")!;
  if (options.custom) {
    custom = options.custom;
    saveCustom(storage, custom);
  }
  const anxietyMode = options.mode === "anxiety" && !options.preview;
  // Phones cap voices at 4 whatever the intensity (GDD: Audio, Mobile limits).
  const platform: Platform = window.matchMedia("(pointer: coarse)").matches ? "mobile" : "desktop";
  const intensityFor = (name: IntensityName) =>
    capForPlatform(settingsFor(name, custom), platform, tuning.audio.maxVoicesMobile);

  // On a phone, fill the screen and hold it sideways: the start button is the user gesture the browser wants for this. Where it is
  // refused (iPhones, embedded pages) nothing happens and the rotate card does the asking instead.
  if (platform === "mobile" && !options.preview) {
    void (async () => {
      try {
        await document.documentElement.requestFullscreen?.();
        await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.("landscape");
      } catch {
        /* not allowed here: carry on */
      }
    })();
  }

  // Building the sound takes a moment (it is all made in code), so say so.
  let cancelled = false;
  const loading = document.createElement('section');
  loading.className = 'panel';
  loading.innerHTML = '<h1>Preparing the forest…</h1><p role="status">Loading the picture and sound. You can leave at any time.</p><button type="button">Not today · find support</button>';
  const cancelStartup = () => {
    cancelled = true; startupVersion++;
    showAftercare(ui,{ helpOnly:true,onStartAgain:openTitle });
  };
  const loadingPage = mountScreen(ui,loading,{ name:'loading',replace:true,onClose:cancelStartup });
  loading.querySelector('button')!.addEventListener('click',() => loadingPage.close());
  engine ??= new Engine(canvas, true, { stencil: false, audioEngine: false });
  const { scene, camera, light, scenery } = createForest();
  const state = new StateModel(intensityFor(options.intensity));
  const audio = new AudioDirector(state.intensity, tuning, platform === "mobile");
  // The start button is the user gesture that unlocks Web Audio (GDD: Mobile limits).
  await audio.init(camera);
  if (cancelled) { audio.stopAll(); scene.dispose(); return; }
  loadingPage.dispose();
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const saved = options.resume ? loadProgress(storage) : null;
  // The cards before the forest: headphones, the worst-fear card (Standard and Full), how to move. Nothing is heard meanwhile.
  if (!options.preview && !options.resume) {
    audio.setPaused(true);
    await new Promise<void>((done) => showIntro(ui, options.intensity, intensityFor(options.intensity).showWorstFearCard, touch, done, () => { cancelled = true; done(); }));
    if (cancelled) { audio.stopAll(); scene.dispose(); showAftercare(ui,{ helpOnly:true,onStartAgain:openTitle }); return; }
    audio.setPaused(false);
  }
  if (options.preview) audio.setPaused(true); // a preview is silent: no voices, no sound at all
  else count({ event: "started", intensity: options.intensity });
  ui.dataset.view = 'experience';
  const session = new AbortController();
  let removeOrientation = () => {};
  let removeDevPanel = () => {};
  const gaze = new GazeChecker(tuning);
  const inputs = new InputSources(canvas, tuning);
  inputs.autoWalk = !!options.preview;
  const stamina = new Stamina(tuning);
  const postFx = new PostFX(scene, camera, tuning);
  const governor = new QualityGovernor(tuning);
  const edgeStatic = new EdgeStatic(tuning);
  let staticLevel = 0;

  // The guides: rabbit first, then the deer a minute later, then the fox (GDD: How guides appear).
  const guides = new GuideDirector(tuning, state.intensity, Math.random);
  const guideHeight = { rabbit: tuning.guides.rabbit.height, deer: tuning.guides.deer.height, support: tuning.guides.support.height };
  const models = Object.fromEntries(GUIDE_ORDER.map((id) => [id, new GuideModel(scene, id, guideHeight[id], tuning.beacon, tuning.guides.premadeWalkSpeed)])) as Record<GuideId, GuideModel>;
  const pulse = new PulseSync(tuning.visual.pulseSeconds);
  const beacon = new Beacon(tuning);
  let elapsed = 0;
  let walked = 0;
  let blurAmount = 0;
  let vignetteAmount = 0;
  let qualityLevel = 0;
  // Visuals follow smoothed copies, so nothing changes faster than about a second.
  let visDistress = 0;
  let visLight = 0;
  let fieldAmount = 0;
  /** 0 in the forest, rising from the moment the way out opens: happier sound blends in at the edge. */
  let hopeAmount = 0;
  // The way out: set when the exit unlocks (GDD: phases 5 and 6).
  let edge: EdgeLine | null = null;
  let phase: "forest" | "edge" | "field" = "forest";
  let autoEased = false;
  const eyeHeight = camera.position.y;
  guides.setEnabled(!anxietyMode); // no guide ever comes in the anxiety-only mode
  let endFadeT = 0;
  let anxietyFrozen = false;
  const anxietyEnd = anxietyMode
    ? createAnxietyEnd(ui, { fadeSeconds: tuning.anxietyMode.fadeSeconds, endAlpha: tuning.anxietyMode.endAlpha, onSeeHelp: () => hud.finish(), onStartAgain: () => location.reload() })
    : null;
  const presenceRng = createRng(Date.now() % 100000);
  const presence = new PresenceDirector(tuning, audio.pacer, presenceRng);
  const presenceFigure = new PresenceFigure(scene, camera, tuning);
  let bobSteps = 0;
  let bobAmount = 0;
  let fieldSeconds = 0;
  let saveTimer = 5;
  let previewSeconds = 0;
  let previewEnded = false;
  let subtitleHtml = "";
  const cueLines: Array<{ html: string; until: number }> = [];
  const subtitleBox = document.createElement("div");
  subtitleBox.className = "subtitles";
  subtitleBox.setAttribute("aria-live", "polite");
  ui.appendChild(subtitleBox);

  let dragging = false;
  let menuPaused = false;
  let rotatePaused = false;
  const applyPause = () => {
    const paused = menuPaused || rotatePaused;
    audio.setPaused(paused);
    inputs.setEnabled(!paused);
  };
  canvas.addEventListener("pointerdown", () => (dragging = true), { signal:session.signal });
  window.addEventListener("pointerup", () => (dragging = false), { signal:session.signal });
  const pitchLimit = (tuning.controls.pitchLimitDegrees * Math.PI) / 180;

  let currentIntensity: IntensityName = options.intensity;
  const reducedNow = () => motionReduced(settings, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  /** Apply the player's settings to everything they touch. Called at the start and whenever the settings screen changes one. */
  const applySettings = (next: Settings) => {
    settings = next;
    camera.fov = (settings.fieldOfView * Math.PI) / 180;
    guides.setAssisted(settings.assistedFollow);
    audio.setMono(settings.monoAudio);
    audio.setVolumes(settings.volumeMusic, settings.volumeAmbience);
    const reduced = reducedNow();
    postFx.reduceMotion = reduced;
    scenery.reducedMotion = reduced;
    edgeStatic.reduced = reduced;
  };
  applySettings(settings);

  if (saved) {
    ({ phase, edge } = restoreJourney(saved, state, guides, { x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y }));
    if (edge) {
      audio.voices.setSilent(true);
      visLight = state.light;
      visDistress = state.distress;
      hopeAmount = 1;
      fieldAmount = phase === "field" ? 1 : 0;
    }
  }

  const endProgress = (finished: boolean) => {
    if (options.preview || anxietyMode) return; // the anxiety-only mode is not saved or resumed
    if (finished) clearProgress(storage);
    else saveProgress(storage, { intensity: currentIntensity, guides: guides.summonedCount, light: state.light, harmony: state.harmony, phase, savedAt: Date.now(), finished: false });
  };
  const aftercareOptions = () => ({ anxietyOnly: anxietyMode, onStartAgain: () => { clearProgress(storage); openTitle(); } });

  /** Explicit safety exit: open the way immediately, independently of the earned exit timer. */
  const goToTheLight = () => {
    if (edge) return;
    const pose = { x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y };
    while (!guides.allSummoned) guides.summonNext(pose);
    state.harmony = 1;
    edge = enterEdge(state, guides, { x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y });
    phase = "edge";
    audio.voices.setSilent(true);
    refreshTiles(camera.position.x, camera.position.z, true);
  };

  const stopExperience = () => {
    anxietyEnd?.dispose();
    menuPaused = true;
    audio.stopAll();
    audio.stopPreview();
    engine.stopRenderLoop();
    inputs.dispose(); session.abort();
    removeOrientation(); removeDevPanel(); edgeStatic.dispose();
    subtitleBox.remove(); hud.dispose(); scene.dispose();
    delete (window as unknown as { __forest?: unknown }).__forest;
  };
  const hud = createHud(ui, {
    onFinish: () => {
      stopExperience();
      endProgress(true);
      if (!options.preview) count({ event: "finished", intensity: currentIntensity, minutes: elapsed / 60 });
    },
    onPause: () => {
      menuPaused = true;
      applyPause();
    },
    onResume: () => {
      menuPaused = false;
      applyPause();
    },
    onEject: () => {
      stopExperience();
      endProgress(false);
      if (!options.preview) count({ event: "ejected", intensity: currentIntensity, phase, minutes: elapsed / 60 });
    },
    onSettings: () => showSettings(ui, settings, storage, {
      onChange: applySettings,
      onClose: () => { audio.stopPreview(); hud.showMenu(); },
      onPreview: (kind) => audio.preview(kind, kind === "voices" ? settings.volumeVoices : kind === "heartbeat" ? settings.volumeHeartbeat : kind === "music" ? settings.volumeMusic : settings.volumeAmbience),
    }),
    onIntensity: (name) => {
      currentIntensity = name;
      dev.intensity = name;
      state.intensity = intensityFor(name);
      audio.setIntensity(state.intensity);
      guides.setIntensity(state.intensity);
    },
    currentIntensity: () => currentIntensity,
    currentCustom: () => custom,
    onCustom: (c) => {
      custom = c;
      saveCustom(storage, custom);
      if (currentIntensity === "custom") {
        state.intensity = intensityFor("custom");
        audio.setIntensity(state.intensity);
        guides.setIntensity(state.intensity);
      }
    },
    onGoToLight: () => goToTheLight(),
    lightButton: !anxietyMode,
    onStay: () => guides.setPlaying(true),
    aftercare: aftercareOptions,
  });
  removeOrientation = watchOrientation(ui, {
    onPortrait: () => {
      rotatePaused = true;
      applyPause();
    },
    onLandscape: () => {
      rotatePaused = false;
      applyPause();
    },
  });

  // Tuning panel (loaded on demand).
  const dev: DevParams = {
    override: false,
    distress: 50,
    intensity: options.intensity,
    peakDistress: tuning.safety.peakDistress,
    brightness: tuning.visual.brightness,
    mix: { master: 1, whispers: 1, echo: 1, drone: 1, strings: 1, pad: 1, wind: 1, night: 1, heartbeat: 1, rhymes: 1, creaks: 1 },
    readout: { distress: 0, light: 0, voices: 0, stamina: 1, guides: "none yet", phase: "forest", harmony: 0, spread: 0, next: "", beacon: 0, bpm: 0, voiceFiles: 0, ambFiles: 0, animals: 0, fps: 0, quality: 0 },
  };
  if (import.meta.env.DEV || options.devPanel) {
    const { createDevPanel } = await import("./ui/devPanel");
    if (session.signal.aborted) return;
    removeDevPanel = createDevPanel(
      dev,
      (name) => {
        state.intensity = intensityFor(name);
        audio.setIntensity(state.intensity);
      },
      {
        summonNextGuide: () => {
          guides.summonNext({ x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y });
        },
        skipToTheWayOut: () => goToTheLight(),
      },
    );
    (window as unknown as { __forest: unknown }).__forest = { state, audio, dev, camera, guides, stamina, tuning, presenceFigure, jump: (seconds: number) => void (elapsed += seconds), debug: () => ({ blurAmount, vignetteAmount, qualityLevel, phase, edge, fieldAmount, visLight }) };
  }

  // Endless forest: the block of tiles around the player is rebuilt when they cross a tile edge,
  // and when the exit unlocks (trees thin out ahead, wildflowers appear in the meadow).
  let trees: Tree[] = [];
  let tileKey = "";
  const refreshTiles = (x: number, z: number, force = false) => {
    const key = `${tileOf(x, tileCfg.tileSize)},${tileOf(z, tileCfg.tileSize)}`;
    if (key === tileKey && !force) return;
    tileKey = key;
    trees = thinTrees(treesAround(x, z, tileCfg), edge, tuning);
    scenery.setTrees(trees, edge ? horizonTrees(edge, tuning) : []);
    const cx = tileOf(x, tileCfg.tileSize);
    const cz = tileOf(z, tileCfg.tileSize);
    const cover: Cover[] = [];
    const flowers: Flower[] = [];
    const grass: Tuft[] = [];
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        for (const c of coverForTile(cx + dx, cz + dz, tuning.scenery.cover, tileCfg.tileSize, tileCfg.clearingRadius)) {
          if (!edge || c.r < keepFraction(along(edge, c.x, c.z), tuning)) cover.push(c);
        }
        if (!edge) continue;
        for (const f of flowersForTile(cx + dx, cz + dz, tuning.visual.flowersPerTile, tileCfg.tileSize)) {
          if (along(edge, f.x, f.z) >= tuning.edge.thinEnd) flowers.push(f);
        }
        for (const t of grassForTile(cx + dx, cz + dz, tuning.scenery.grassPerTile, tileCfg.tileSize)) {
          if (along(edge, t.x, t.z) >= tuning.edge.thinEnd) grass.push(t);
        }
      }
    scenery.setCover(cover);
    scenery.setFlowers(flowers);
    scenery.setGrass(grass);
  };
  refreshTiles(camera.position.x, camera.position.z);

  engine.runRenderLoop(() => {
    if (!(menuPaused || rotatePaused)) {
      const dt = Math.min(engine.getDeltaTime() / 1000, 0.1);

      // Move: arrows/WASD or one-thumb touch, then slide around any trunks.
      const pose = { x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y };
      elapsed += dt;
      const before = { x: pose.x, z: pose.z };
      const { input, turnDegPerSecond } = inputs.read();
      const walking = input.forward > 0;
      const running = stamina.update(dt, !!input.run, walking);
      stepPlayer(pose, { ...input, run: running }, dt, turnDegPerSecond * settings.turningSpeed, tuning);
      resolveTrunks(pose, trees, tuning.world.trunkRadius, tuning.world.playerRadius);
      camera.position.x = pose.x;
      camera.position.z = pose.z;
      camera.rotation.y = pose.yaw;
      refreshTiles(pose.x, pose.z);
      // Footsteps: one each stride of actual walking (not when pushing against a trunk), on leaves in the forest and grass in the meadow.
      const movedNow = Math.hypot(pose.x - before.x, pose.z - before.z);
      walked += movedNow;
      // Head bob: the eyes dip with each step and the view rocks a little from side to side, easing in and out with walking.
      // Only height and roll change (never the position the player steers by); off for people who ask to reduce motion.
      const bob = tuning.controls.headBob;
      bobSteps += movedNow / strideMetres(tuning.scenery.footsteps.strideMetres, running);
      bobAmount += ((movedNow > 0.003 && !reducedNow() ? 1 : 0) - bobAmount) * Math.min(1, dt * 6);
      const bobScale = bobAmount * (running ? bob.runFactor : 1);
      camera.position.y = eyeHeight - bob.vertical * bobScale * (0.5 + 0.5 * Math.cos(2 * Math.PI * bobSteps));
      camera.rotation.z = ((bob.rollDegrees * Math.PI) / 180) * bobScale * Math.sin(Math.PI * bobSteps);
      const stride = strideMetres(tuning.scenery.footsteps.strideMetres, running);
      if (walked >= stride) {
        walked = 0;
        audio.footstep(fieldAmount > 0.5 ? "grass" : "leaves", running);
      }
      // "Moving" is the player's intent, so pushing against a trunk is not rumination.
      const moving = input.forward !== 0;

      // Keep the view near the horizon: clamp pitch, and drift back to level
      // when the player isn't dragging, so newcomers never end up staring at the ground.
      camera.rotation.x = Math.max(-pitchLimit, Math.min(pitchLimit, camera.rotation.x));
      if (!dragging) camera.rotation.x *= Math.exp(-dt * (3 / tuning.controls.pitchLevelSeconds));

      const listener: Listener = { x: pose.x, z: pose.z, yaw: pose.yaw };

      // Gaze check: facing a voice makes it jump behind you and spikes Distress.
      const chased = gaze.update(dt, listener, audio.voices.emitters);
      for (const e of chased) audio.voices.relocate(e, listener);

      // Guides: the rabbit appears first, then the deer, then the fox; paths drift together.
      const velocity = { vx: (pose.x - before.x) / dt, vz: (pose.z - before.z) / dt };
      const following = guides.update(
        dt,
        elapsed,
        state.distress,
        pose,
        velocity,
        state.harmony,
        (pos) => resolveTrunks(pos, trees, tuning.world.trunkRadius, tuning.world.guideBodyRadius),
        (x, z, dx, dz) => steerAround(x, z, dx, dz, trees, tuning.world.trunkRadius, tuning.world.guideBodyRadius, tuning.world.avoidLookAhead, tuning.world.avoidMargin),
      );
      pulse.update(dt, state.harmony);
      // Help is easy to find: if the player isn't following, the guides become easier to see and hear.
      const onScreen = GUIDE_ORDER.some((id) => guides.guides[id].visible && guides.guides[id].state !== "resting" && guides.guides[id].alpha > 0.3);
      const help = beacon.update(dt, onScreen, following.size);
      for (const id of GUIDE_ORDER) models[id].update(dt, guides.guides[id], pulse.value(id), help);

      tuning.safety.peakDistress = dev.peakDistress; // the panel can retune "peak" while playing
      state.guidesArrived = guides.summonedCount;
      state.update({ dt, moving, running, chases: chased.length, following });

      // The feeling of being watched: rare, paced, only while Distress is up and the player is not fully helped. Never in the preview.
      // The anxiety-only mode ends by itself after its time: a slow fade, the sound fading with it, then a message.
      if (anxietyEnd) {
        if (!anxietyEnd.started && elapsed >= tuning.anxietyMode.seconds) anxietyEnd.start();
        if (anxietyEnd.started) endFadeT += dt;
        // When the fade is done and the message is up, hold everything still.
        if (anxietyEnd.started && endFadeT > tuning.anxietyMode.fadeSeconds + 0.7 && !anxietyFrozen) {
          anxietyFrozen = true;
          menuPaused = true;
          applyPause();
        }
      }
      const watchedBy = options.preview || state.age < tuning.orientation.seconds || (anxietyEnd && anxietyEnd.started) ? null : presence.update(dt, { distress: state.distress, helped: state.helped, field: fieldAmount });
      const pr = tuning.presence;
      const between = (r: readonly number[]) => r[0] + presenceRng() * (r[1] - r[0]);
      const presenceStrength = Math.min(1, state.intensity.escalationSpeed);
      if (watchedBy === "behind") audio.music.presenceBehind(listener, between(pr.behind.bearingDeg), pr.behind.volume * presenceStrength, between(pr.behind.distance));
      else if (watchedBy === "hush") audio.music.hush();
      else if (watchedBy === "peripheral" && !reducedNow()) {
        const side = presenceRng() < 0.5 ? -1 : 1;
        presenceFigure.show(side, between(pr.peripheral.distance), between(pr.peripheral.lingerSeconds));
        audio.music.cues.push({ text: "a faint shadow at the edge of your view", bearing: pose.yaw + side * Math.PI / 2 });
      }
      presenceFigure.update(dt, camera.rotation.y, reducedNow(), fieldAmount < 0.3 && state.helped < 3, presenceStrength);

      // The way out: once the exit unlocks, the edge appears ahead along the guides' path.
      if (!edge && state.exitUnlocked) {
        // The guides have been leading along one way all along; the edge appears ahead on it.
        edge = enterEdge(state, guides, pose);
        phase = "edge";
        audio.voices.setSilent(true); // the meadow has no voices (see VoiceDirector.setSilent)
        refreshTiles(pose.x, pose.z, true);
      }
      const distanceOut = edge ? along(edge, pose.x, pose.z) : 0;
      if (phase === "edge" && edge && inField(distanceOut, tuning)) {
        phase = "field";
        state.settleTarget = tuning.edge.distressInField;
        guides.restAll(pose); // the guides settle nearby, resting
      }
      if (phase === "field") {
        fieldSeconds += dt;
        if (fieldSeconds >= tuning.edge.finishButtonAfterSeconds) hud.showFinish();
      }
      if (dev.override && phase === "forest") state.distress = dev.distress;
      // Safety nets for someone who has been at their peak for a while (GDD: Get-outs during play). Neither ever pauses play.
      if (phase === "forest" && !options.preview) {
        if (state.peakSeconds === 0) autoEased = false; // a later peak gets its own help
        if (state.peakSeconds >= tuning.safety.checkInAfterPeakSeconds) hud.showCheckIn();
        if (!anxietyMode && state.intensity.autoEase && !autoEased && state.peakSeconds >= tuning.safety.autoEaseAfterPeakSeconds) {
          autoEased = true;
          guides.easeNow(pose);
        }
      }

      const guideAudio: Partial<Record<GuideId, { x: number; y: number; z: number; alpha: number }>> = {};
      for (const id of GUIDE_ORDER) {
        const g = guides.guides[id];
        if (g.visible) guideAudio[id] = { x: g.x, y: guideHeight[id], z: g.z, alpha: g.alpha };
      }
      let birdEverySeconds: number | null = null;
      if (state.age < tuning.orientation.seconds + 10) birdEverySeconds = tuning.orientation.birdEverySeconds; // nature while the player finds their feet
      if (phase === "field") birdEverySeconds = tuning.atmosphere.meadow.birdEverySeconds;
      else if (fieldAmount > 0.3 || hopeAmount > 0.35) birdEverySeconds = tuning.atmosphere.meadow.birdEverySeconds * 1.5;
      else if (state.supportFactor > 0) birdEverySeconds = tuning.guides.support.chirpEverySeconds * (1 + 1.3 * (1 - state.supportFactor));
      audio.update(dt, listener, state.distress, {
        running,
        voiceReduction: state.voiceReduction,
        guides: guideAudio,
        birdEverySeconds,
        birdChorus: fieldAmount > 0.3,
        harmony: state.harmony,
        helped: state.helped,
        beacon: help,
        atmosphere: { distress: state.distress, light: state.light, rabbit: state.rabbitFactor, harmony: state.harmony, field: fieldAmount, hope: Math.max(hopeAmount, fieldAmount), maxBpm: state.intensity.maxHeartbeatBpm },
        gains: (() => {
          // The tuning panel's sliders times the player's volume settings.
          const m = mixMultipliers(settings);
          const g = { ...dev.mix };
          for (const k of Object.keys(m) as Array<keyof typeof m>) g[k] = dev.mix[k] * m[k];
          if (anxietyEnd && anxietyEnd.started) g.master *= 1 - anxietyEnd.progress(endFadeT); // everything fades away with the picture
          return g;
        })(),
      });

      // Subtitles with where each voice is (and, in mono, the direction alone): from the voices that are sounding now.
      for (const cue of audio.music.cues.splice(0)) cueLines.push({ html: `<div class="line"><span class="where">${cue.bearing === null ? "" : describeDirection(cue.bearing - pose.yaw).arrow + " " + describeDirection(cue.bearing - pose.yaw).label}</span>${settings.subtitles ? cue.text : ""}</div>`, until: elapsed + 3.5 });
      while (cueLines.length > 0 && cueLines[0].until < elapsed) cueLines.shift();
      if (settings.subtitles || settings.monoAudio) {
        const lines = cueLines.map((c) => c.html).join("") + audio.voices.emitters
          .slice(-2)
          .map((e) => {
            const d = describeDirection(e.angle - pose.yaw);
            return `<div class="line"><span class="where">${d.arrow} ${d.label}</span>${settings.subtitles ? e.line.text : ""}</div>`;
          })
          .join("");
        if (lines !== subtitleHtml) {
          subtitleHtml = lines;
          subtitleBox.innerHTML = lines;
        }
      } else if (subtitleHtml) {
        subtitleHtml = "";
        subtitleBox.innerHTML = "";
      }

      // Save progress every few seconds, so an unfinished visit can be picked up again (never in the preview).
      saveTimer -= dt;
      if (saveTimer <= 0 && !options.preview) {
        saveTimer = 5;
        endProgress(false);
      }

      // The silent preview ends by itself.
      if (options.preview) {
        previewSeconds += dt;
        if (previewSeconds >= tuning.preview.seconds && !previewEnded) {
          previewEnded = true;
          menuPaused = true;
          stopExperience();
          const previewPage = document.createElement('section');
          previewPage.className = 'panel';
          previewPage.innerHTML = `<h1>A quiet look at the forest</h1><p>That preview had no sound. The experience includes whispers, a heartbeat and music. You can choose how intense it is before starting.</p><div class="actions"><button id="preview-done" type="button">Back to the start</button><button id="preview-help" type="button">Find support</button></div>`;
          mountScreen(ui,previewPage,{ name:'preview-end',replace:true });
          previewPage.querySelector('#preview-done')!.addEventListener('click',openTitle);
          previewPage.querySelector('#preview-help')!.addEventListener('click',() => showAftercare(ui,{helpOnly:true,onStartAgain:openTitle}));
          return;
        }
      }

      // Visuals: Distress darkens, Light pushes the fog back and warms the sky, the rabbit thins
      // the fog, and the meadow is the brightest place. All smoothed.
      visDistress = smooth(visDistress, state.distress, dt, tuning.visual.blurRampSeconds);
      visLight = smooth(visLight, state.light, dt, tuning.visual.lightRampSeconds);
      hopeAmount = smooth(hopeAmount, edge ? 1 : 0, dt, tuning.visual.hopeRampSeconds);
      fieldAmount = smooth(fieldAmount, edge ? fieldMix(distanceOut, tuning) : 0, dt, tuning.visual.fieldRampSeconds);
      const vis = visualParams({ distress: visDistress, light: visLight, rabbit: state.rabbitFactor, sync: state.harmony, field: fieldAmount, brightness: dev.brightness }, tuning);
      scene.fogDensity = vis.fogDensity;
      scene.fogColor = new Color3(...vis.sky);
      scene.clearColor = new Color4(...vis.sky, 1);
      light.intensity = vis.ambient;
      scenery.update(pose.x, pose.z, fieldAmount, vis.ground);
      scenery.animate(dt, visLight, fieldAmount);

      // Stillness blur and tunnel vision, always smoothed, stepped down on slow devices.
      // The continuous disturbances rise and fall slowly (each on its own long rhythm, never below two thirds), so they are felt in waves
      // and not as a constant wash. Distress still sets how strong they are.
      const swell = (i: number) => 0.66 + 0.34 * (0.5 + 0.5 * Math.sin((2 * Math.PI * elapsed) / tuning.presence.swellSeconds[i] + i * 2.1));
      blurAmount = smooth(blurAmount, blurTarget(state.distress, state.stillSeconds, state.intensity, tuning) * swell(0) * (1 - tuning.guides.support.blurClear * state.supportFactor), dt, tuning.visual.blurRampSeconds);
      vignetteAmount = smooth(vignetteAmount, vignetteTarget(state.distress, tuning), dt, tuning.visual.blurRampSeconds);
      const level = governor.update(dt);
      if (level !== qualityLevel) {
        qualityLevel = level;
        if (level >= 2) engine.setHardwareScalingLevel(tuning.quality.lowResolutionScale);
      }
      postFx.apply(blurAmount, vignetteAmount, qualityLevel < 1);
      // Disturbances that follow Distress, all capped by the intensity (a share of the Full cap) and smoothed over seconds:
      // colour fringing at the edges, tunnel vision (the picture narrows), and a slow, faint swaying of the view (dizziness).
      const share = Math.min(1, state.intensity.maxBlur / tuning.visual.blurMax);
      const felt = (visDistress / 100) * share * (1 - fieldAmount);
      postFx.fringe(felt * swell(1), qualityLevel < 2);
      const calm = reducedNow();
      camera.fov = ((settings.fieldOfView * Math.PI) / 180) * (1 - (calm ? 0 : tuning.visual.fovNarrow * felt));
      camera.rotation.z += calm ? 0 : ((tuning.visual.dizzyRollDegrees * Math.PI) / 180) * felt * swell(2) * Math.sin((2 * Math.PI * elapsed) / tuning.visual.dizzySeconds);
      postFx.grade(vis.grade, qualityLevel);
      // Static at the screen edges: capped by the intensity, smoothed over seconds, never in the meadow, off on the slowest phones.
      staticLevel = smooth(staticLevel, qualityLevel >= 2 ? 0 : staticAmount(visDistress, state.intensity.maxStatic, tuning) * swell(2) * (1 - fieldAmount), dt, 2.5);
      edgeStatic.update(dt, staticLevel, state.intensity.maxStatic);

      dev.readout.distress = state.distress;
      dev.readout.light = state.light;
      dev.readout.voices = audio.voices.emitters.length;
      dev.readout.stamina = stamina.level;
      dev.readout.guides = GUIDE_ORDER.map((id) => `${id[0].toUpperCase()}:${guides.guides[id].visible ? (following.has(id) ? "follow" : guides.guides[id].state) : "-"}`).join(" ");
      dev.readout.phase = phase;
      dev.readout.harmony = state.harmony;
      dev.readout.next = guides.firstGuideIn !== null ? `first guide in ${Math.ceil(guides.firstGuideIn)} s` : guides.allSummoned ? "all here" : `after ${Math.max(0, Math.ceil((guides.summonedCount === 1 ? tuning.guides.intro.secondAfterFollowSeconds : tuning.guides.intro.thirdAfterFollowSeconds) - guides.followProgress))} s following`;
      dev.readout.beacon = help;
      dev.readout.bpm = audio.music.last?.bpm ?? 0;
      dev.readout.voiceFiles = audio.realVoiceFiles;
      dev.readout.ambFiles = audio.music.recordedFiles;
      dev.readout.animals = GUIDE_ORDER.filter((id) => models[id].usingPremade).length;
      dev.readout.spread = guides.separation;
      dev.readout.fps = engine.getFps();
      dev.readout.quality = qualityLevel;
    }
    scene.render();
  });
}

window.addEventListener("resize", () => engine?.resize());
// Offline: after the first visit the experience can be played again with no network (only in a production build, only on a secure page).
if (import.meta.env.PROD && "serviceWorker" in navigator && window.isSecureContext) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("./sw.js").catch(() => undefined));
}
const ui = document.getElementById("ui")!;

async function begin(options: BeginOptions): Promise<void> {
  const version = ++startupVersion;
  try { await start(options); }
  catch (error) {
    if (version !== startupVersion) return;
    console.error('Unable to prepare the experience',error);
    engine?.stopRenderLoop();
    const page = document.createElement('section'); page.className = 'panel';
    page.innerHTML = '<h1>The forest could not load</h1><p>You can try again, or find support without starting the experience.</p><div class="actions"><button id="load-retry" type="button">Try again</button><button id="load-help" type="button">Find support</button></div>';
    mountScreen(ui,page,{name:'load-error',replace:true});
    page.querySelector('#load-retry')!.addEventListener('click',() => location.reload());
    page.querySelector('#load-help')!.addEventListener('click',() => showAftercare(ui,{helpOnly:true,onStartAgain:openTitle}));
  }
}

function openTitle(): void {
  showTitle(ui, {
    onBegin: (options) => void begin(options),
    onSettings: () => showSettings(ui, settings, storage, { onChange: (next) => (settings = next), onClose: openTitle }),
    onCredits: () => showCredits(ui, openTitle),
  }, custom, (c) => {
    custom = c;
    saveCustom(storage, custom);
  });
}

// After an unfinished visit, the person lands in aftercare first, with "Carry on" as a quiet second choice
// (CLAUDE.md, non-negotiable 1). Otherwise, the title screen.
const unfinished = loadProgress(storage);
if (resumable(unfinished, Date.now())) {
  showAftercare(ui, {
    onContinue: () => void begin({ intensity: unfinished!.intensity, devPanel: false, resume: true }),
    onStartAgain: () => {
      clearProgress(storage);
      openTitle();
    },
  });
} else {
  openTitle();
}
