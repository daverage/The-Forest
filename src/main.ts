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
import { Color3 } from "@babylonjs/core/Maths/math.color";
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
import { ApparitionDirector, WatcherDirector } from "./visual/watcherDirector";
import { showSettings } from "./ui/settingsScreen";
import { loadSettings, mixMultipliers, motionReduced, type KeyValueStore, type Settings } from "./ui/settings";
import { clearProgress, loadProgress, resumable, saveProgress } from "./ui/save";
import { showAftercare } from "./ui/aftercare";
import { track, type AnalyticsEvent } from "./ui/analytics";
import { describeDirection } from "./audio/direction";
import { exploreSeed, generateExploreMap, gladeAt, mapOut, mapTreeLine, pathDistance, treeAllowed, edgeRadius, type ExploreMap } from "./world/exploreMap";
import { Wildlife, WILD_KINDS, type WildKind } from "./world/wildlife";
import { findSolids, insideFind, nearFind, placeFinds, readingFind, signposts, streamProps, type Find } from "./world/finds";
import { bankPlants, nearestOnStream, streamDistance } from "./world/stream";
import { StreamMeshes } from "./visual/stream";
import { FindMeshes } from "./visual/findMeshes";
import { createFindCard } from "./ui/findCard";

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
  scene.skipPointerMovePicking = true; // movement and collisions use our world data, with no mesh picking
  scene.fogMode = Scene.FOGMODE_EXP2;

  const camera = new UniversalCamera("player", new Vector3(0, tuning.player.heightMetres * tuning.player.eyeFraction, 0), scene); // eyes of a 5 ft 8 in person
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
  scenery.useSkyPhoto(new URL(tuning.scenery.skyPhoto.file, document.baseURI).href); // explore's and the meadow's sky
  void scenery.loadScans(new URL("models/scans/", document.baseURI).href, new URL("textures/", document.baseURI).href);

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
  /** Explore: a calm daytime forest with nothing frightening in it, a new one each visit, the meadow all the way round. */
  const exploreMode = options.mode === "explore" && !options.preview;
  const worldSeed = exploreMode ? exploreSeed(Math.random) : 1;
  /** Explore's whole map (edge, footpaths, glades), made now, before the first step, so the meadow is at a real, fixed distance. */
  const exploreMap: ExploreMap | null = exploreMode ? generateExploreMap(worldSeed, tuning) : null;
  /** Explore's things to find (stones, a cairn, a ruin...), each with a few words about one mental health problem. */
  const finds: Find[] = exploreMap ? placeFinds(exploreMap, tuning) : [];
  /** The brook's waterfall and footbridges: drawn and solid like finds, never read. */
  const props: Find[] = exploreMap ? streamProps(exploreMap, tuning) : [];
  const placed = [...finds, ...props];
  /** Long grass and ferns along the brook's banks (made once; the ones near the player are added to each tile refresh). */
  const banks = exploreMap?.stream ? bankPlants(exploreMap.stream, tuning) : { tufts: [], ferns: [] };
  /** How far down into the brook's channel the player is here (0 out of it, and on a bridge): the eyes dip and steps splash. */
  const wadingDepth = (p: { x: number; z: number }): number => {
    const stream = exploreMap?.stream;
    if (!stream) return 0;
    const st = tuning.explore.stream;
    const d = streamDistance(stream, p.x, p.z, tuning);
    if (d >= st.bankWidth || stream.bridges.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < st.bridgeLength / 2 + 0.3)) return 0;
    return st.depth * 0.6 * Math.min(1, (st.bankWidth - d) / (st.bankWidth + st.halfWidth * 0.5));
  };
  /** Their solid parts, as trunks the player and the animals go round. */
  /** Signposts by each path near the start, pointing out to the meadow. */
  const signs = exploreMap ? signposts(exploreMap, tuning) : [];
  /** Each find's collision once its models have loaded (sliced from their real shape); until then its rough footprint. */
  const findShapes = new Map<Find, Array<{ x: number; z: number; r: number }>>();
  const buildColliders = (): Tree[] =>
    [...placed.flatMap((f) => findShapes.get(f) ?? findSolids(f)), ...signs.map((sp) => ({ x: sp.x, z: sp.z, r: 0.15 }))].map((c) => ({ x: c.x, z: c.z, scale: c.r / tuning.world.trunkRadius, r: 0 }));
  let findColliders: Tree[] = buildColliders();
  const foundIds = new Set<string>();
  let reading: Find | null = null;
  /** The find whose words the player closed: they stay closed until the player walks away from it. */
  let closedFind: Find | null = null;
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
  let startupAudio: AudioDirector | null = null;
  const loading = document.createElement('section');
  loading.className = 'panel';
  loading.innerHTML = '<p class="eyebrow">A moment before the walk</p><h1>Preparing the forest…</h1><p role="status">Preparing the picture and sound…</p><progress aria-label="Preparation progress"></progress><p class="small">You can leave at any time.</p><button type="button">Not today · find support</button>';
  const cancelStartup = () => {
    cancelled = true; startupVersion++;
    startupAudio?.stopAll();
    showAftercare(ui,{ helpOnly:true,onStartAgain:openTitle });
  };
  const loadingPage = mountScreen(ui,loading,{ name:'loading',replace:true,onClose:cancelStartup });
  loading.querySelector('button')!.addEventListener('click',() => loadingPage.close());
  engine ??= new Engine(canvas, true, { stencil: false, audioEngine: false });
  const { scene, camera, light, scenery } = createForest();
  const state = new StateModel(intensityFor(options.intensity));
  const audio = new AudioDirector(state.intensity, tuning, platform === "mobile");
  startupAudio = audio;
  // The start button is the user gesture that unlocks Web Audio (GDD: Mobile limits).
  await audio.init(camera, { mode: options.preview ? "preview" : exploreMode ? "explore" : anxietyMode ? "anxiety" : "journey", onProgress: (stage, done, total) => {
    if (cancelled) return;
    loading.querySelector('[role="status"]')!.textContent = total > 1 ? `${stage}: ${done} of ${total}` : stage;
    const bar = loading.querySelector("progress")!;
    bar.max = Math.max(1, total);
    bar.value = done;
  } });
  if (exploreMap?.stream) void audio.enableWater(); // the brook, placed each frame
  if (cancelled) { audio.stopAll(); scene.dispose(); return; }
  loadingPage.dispose();
  const touch = window.matchMedia("(pointer: coarse)").matches;
  const saved = options.resume ? loadProgress(storage) : null;
  // The cards before the forest: headphones, the worst-fear card (Standard and Full), how to move. Nothing is heard meanwhile.
  if (!options.preview && !options.resume) {
    audio.setPaused(true);
    await new Promise<void>((done) => showIntro(ui, options.intensity, !exploreMode && intensityFor(options.intensity).showWorstFearCard, touch, done, () => { cancelled = true; done(); }));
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
  let totalWalked = 0;
  let blurAmount = 0;
  let vignetteAmount = 0;
  let qualityLevel = 0;
  // Visuals follow smoothed copies, so nothing changes faster than about a second.
  let visDistress = 0;
  /** The player's brightness setting as shown: it glides to a new value (no sudden light changes). */
  let visBrightness = settings.brightness;
  let visLight = 0;
  let fieldAmount = 0;
  /** 0 in the forest, rising from the moment the way out opens: happier sound blends in at the edge. */
  let hopeAmount = 0;
  // The way out: set when the exit unlocks (GDD: phases 5 and 6).
  let edge: EdgeLine | null = null;
  let phase: "forest" | "edge" | "field" = "forest";
  let autoEased = false;
  const eyeHeight = camera.position.y;
  guides.setEnabled(!anxietyMode && !exploreMode); // no guide ever comes in the anxiety-only mode or in explore
  // Explore: no voices at all, more broadleaves, and the animals going about their lives (natural colours, no glow).
  if (exploreMode) {
    audio.voices.setSilent(true);
    scenery.species = tuning.explore.species;
    scenery.setPaths(exploreMap!.paths, tuning.explore.map.pathHalfWidth, tuning.explore.map.pathColor);
    scenery.useDaySky(tuning.explore.visual.skyDome.horizon, tuning.explore.visual.skyDome.zenithTint, tuning.explore.visual.skyDome.clouds);
    visLight = 100;
    audio.music.playlistStart = Math.floor(Math.random() * tuning.atmosphere.recordedPlaylist.length); // a different track first each visit
  }
  const findMeshes = finds.length > 0 ? new FindMeshes(scene, placed, tuning, signs) : null;
  if (findMeshes)
    findMeshes.onSolids = (f, solids) => {
      findShapes.set(f, solids);
      findColliders = buildColliders();
      refreshTiles(camera.position.x, camera.position.z, true);
    };
  const streamMeshes = exploreMap?.stream ? new StreamMeshes(scene, exploreMap.stream, tuning, scenery.groundForWater()) : null;
  let readingPaused = false;
  const findCard = finds.length > 0 ? createFindCard(ui, tuning.explore.finds.fadeSeconds, () => {
        closedFind = reading;
        findCard?.show(null);
      }, canvas, active => {
        readingPaused = active;
        if (active && reading) foundIds.add(reading.text.id);
        applyPause();
      }) : null;
  const wildlife = exploreMode ? new Wildlife(tuning, createRng(worldSeed % 100000)) : null;
  const wildId: Record<WildKind, GuideId> = { deer: "deer", fox: "support", rabbit: "rabbit" };
  /** What the animals need to know about the world round them (trunks to go round, glades to graze in). */
  const wildWorld = () => ({
    push: (pos: { x: number; z: number }) => resolveTrunks(pos, trees, tuning.world.trunkRadius, tuning.world.guideBodyRadius),
    steer: (x: number, z: number, dx: number, dz: number) => steerAround(x, z, dx, dz, trees, tuning.world.trunkRadius, tuning.world.guideBodyRadius, tuning.world.avoidLookAhead, tuning.world.avoidMargin),
    glades: exploreMap?.glades,
    paths: exploreMap?.paths,
  });
  const wildModels = wildlife
    ? (Object.fromEntries(WILD_KINDS.map((k) => [k, new GuideModel(scene, wildId[k], tuning.explore.wildlife.kinds[k].height, tuning.beacon, tuning.guides.premadeWalkSpeed, tuning.explore.wildlife.kinds[k].color)])) as Record<WildKind, GuideModel>)
    : null;
  let endFadeT = 0;
  let anxietyFrozen = false;
  const anxietyEnd = anxietyMode
    ? createAnxietyEnd(ui, { fadeSeconds: tuning.anxietyMode.fadeSeconds, endAlpha: tuning.anxietyMode.endAlpha, onSeeHelp: () => hud.finish(), onStartAgain: () => location.reload() })
    : null;
  const presenceRng = createRng(Date.now() % 100000);
  const presence = new PresenceDirector(tuning, audio.pacer, presenceRng);
  const presenceFigure = new PresenceFigure(scene, camera, tuning);
  const watcher = new WatcherDirector(tuning, presenceRng);
  const apparitionFigure = new PresenceFigure(scene, camera, tuning, "apparition");
  const apparition = new ApparitionDirector(tuning, presenceRng);
  /** Has this sighting's "footsteps behind you" subtitle been shown? */
  let followerCued = false;
  let bobSteps = 0;
  let bobAmount = 0;
  let fieldSeconds = 0;
  let saveTimer = 5;
  let previewSeconds = 0;
  let previewEnded = false;
  let subtitleHtml = "";
  let diagnosticTimer = 0;
  const cueLines: Array<{ html: string; until: number }> = [];
  const subtitleBox = document.createElement("div");
  subtitleBox.className = "subtitles";
  subtitleBox.setAttribute("aria-live", "polite");
  ui.appendChild(subtitleBox);

  let dragging = false;
  let menuPaused = false;
  let rotatePaused = false;
  const applyPause = () => {
    const paused = menuPaused || rotatePaused || readingPaused;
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
    if (options.preview || anxietyMode || exploreMode) return; // the anxiety-only mode and explore are not saved or resumed
    if (finished) clearProgress(storage);
    else saveProgress(storage, { intensity: currentIntensity, guides: guides.summonedCount, light: state.light, harmony: state.harmony, phase, savedAt: Date.now(), finished: false });
  };
  const aftercareOptions = () => ({ anxietyOnly: anxietyMode, onStartAgain: () => { clearProgress(storage); openTitle(); } });

  /** Explicit safety exit: open the way immediately, independently of the earned exit timer. */
  const goToTheLight = () => {
    if (edge || exploreMode) return; // explore has no way out to open: the meadow is all round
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
    subtitleBox.remove(); findCard?.dispose(); hud.dispose(); scene.dispose();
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
    lightButton: !anxietyMode && !exploreMode,
    intensityChoice: !exploreMode,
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
    mode: exploreMode ? "explore" : anxietyMode ? "anxiety" : "journey",
    override: false,
    distress: 50,
    intensity: options.intensity,
    peakDistress: tuning.safety.peakDistress,
    brightness: tuning.visual.brightness,
    mix: (({ $comment: _, ...levels }) => levels)(tuning.audio.mixDefaults),
    readout: { distress: 0, light: 0, voices: 0, stamina: 1, guides: "none yet", phase: "forest", harmony: 0, spread: 0, next: "", beacon: 0, bpm: 0, voiceFiles: 0, ambFiles: 0, animals: 0, fps: 0, quality: 0, sound: "" },
    explore: { seed: worldSeed, fromStart: 0, toMeadow: 0, path: 0, glade: "", animals: "", nextAnimal: 0, finds: "", last: "" },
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
      exploreMap && wildlife ? {
        map: exploreMap,
        where: () => ({ x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y, animals: wildlife.animals.filter((a) => a.visible).map((a) => ({ x: a.x, z: a.z, kind: a.kind })) }),
        summonAnimal: () => wildlife.summon({ x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y }, wildWorld()),
        jumpToEdge: () => {
          // Just inside the edge, in the direction the player faces, looking out.
          const yaw = camera.rotation.y;
          const r = edgeRadius(exploreMap, Math.sin(yaw), Math.cos(yaw)) - 30;
          camera.position.x = Math.sin(yaw) * r;
          camera.position.z = Math.cos(yaw) * r;
          refreshTiles(camera.position.x, camera.position.z, true);
        },
        finds,
        found: () => foundIds,
        jumpToFind: () => {
          // To the nearest find not read yet (or the nearest of all), standing a few metres in front of it.
          const left = finds.filter((f) => !foundIds.has(f.text.id));
          const pool = left.length > 0 ? left : finds;
          const f = pool.reduce((a, b) => (Math.hypot(a.x - camera.position.x, a.z - camera.position.z) <= Math.hypot(b.x - camera.position.x, b.z - camera.position.z) ? a : b));
          const back = f.clear * 0.4 + 3; // near enough that its words show
          camera.position.x = f.x - Math.sin(f.rot) * back;
          camera.position.z = f.z - Math.cos(f.rot) * back;
          camera.rotation.y = f.rot; // facing it
          refreshTiles(camera.position.x, camera.position.z, true);
          return `${f.text.title} (${f.kind})`;
        },
        jumpToSpring: () => {
          const st = exploreMap.stream;
          if (!st) return false;
          // Downstream of the spring, looking back at it.
          const back = tuning.explore.stream.poolRadius + 4;
          camera.position.x = st.pool.x + Math.sin(st.pool.flow) * back;
          camera.position.z = st.pool.z + Math.cos(st.pool.flow) * back;
          camera.rotation.y = st.pool.flow + Math.PI;
          refreshTiles(camera.position.x, camera.position.z, true);
          return true;
        },
        jumpToPath: () => {
          let best = { x: 0, z: 0, d: Infinity, yaw: 0 };
          for (const path of exploreMap.paths) for (let i = 1; i < path.length; i++) {
            const d = Math.hypot(path[i].x - camera.position.x, path[i].z - camera.position.z);
            if (d < best.d) best = { x: path[i].x, z: path[i].z, d, yaw: Math.atan2(path[i].x - path[i - 1].x, path[i].z - path[i - 1].z) };
          }
          camera.position.x = best.x;
          camera.position.z = best.z;
          camera.rotation.y = best.yaw; // facing along it, outwards
          refreshTiles(camera.position.x, camera.position.z, true);
        },
        backToStart: () => {
          camera.position.x = 0;
          camera.position.z = 0;
          refreshTiles(0, 0, true);
        },
      } : null,
    );
    (window as unknown as { __forest: unknown }).__forest = { state, audio, dev, camera, guides, stamina, tuning, scenery, presenceFigure, apparitionFigure, jump: (seconds: number) => void (elapsed += seconds), debug: () => ({ blurAmount, vignetteAmount, qualityLevel, phase, edge, fieldAmount, visLight }) };
  }

  // Endless forest: the block of tiles around the player is rebuilt when they cross a tile edge,
  // and when the exit unlocks (trees thin out ahead, wildflowers appear in the meadow).
  let trees: Tree[] = [];
  let tileKey = "";
  const refreshTiles = (x: number, z: number, force = false) => {
    scenery.setViewPosition(x, z);
    const key = `${tileOf(x, tileCfg.tileSize)},${tileOf(z, tileCfg.tileSize)}`;
    if (key === tileKey && !force) return;
    tileKey = key;
    const cx = tileOf(x, tileCfg.tileSize);
    const cz = tileOf(z, tileCfg.tileSize);
    const cover: Cover[] = [];
    const flowers: Flower[] = [];
    const grass: Tuft[] = [];
    if (exploreMap) {
      // Explore: everything from the map made at load. Nothing grows on a path or in a glade; the meadow begins at the map's edge.
      const map = exploreMap;
      const out = (px: number, pz: number) => mapOut(map, px, pz, tuning);
      // Nothing grows on a path or in the brook.
      const onPath = (p: { x: number; z: number }) => pathDistance(map, p.x, p.z) < tuning.explore.map.pathHalfWidth || (!!map.stream && streamDistance(map.stream, p.x, p.z, tuning) < tuning.explore.stream.bankWidth + 0.2); // nor on its banks, which slope down below the floor
      trees = treesAround(x, z, tileCfg, 1, worldSeed).filter((t) => treeAllowed(map, t, tuning) && !nearFind(placed, t.x, t.z));
      scenery.setTrees(trees, mapTreeLine(map, x, z, tuning));
      // The finds' stones and walls collide like trunks (added after the trees are drawn, so they are not drawn as trees).
      trees = [...trees, ...findColliders.filter((c) => Math.abs(c.x - x) < 2 * tileCfg.tileSize && Math.abs(c.z - z) < 2 * tileCfg.tileSize)];
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++) {
          for (const c of coverForTile(cx + dx, cz + dz, tuning.explore.cover, tileCfg.tileSize, 0, worldSeed + 11)) if (treeAllowed(map, c, tuning) && !nearFind(placed, c.x, c.z)) cover.push(c);
          for (const f of flowersForTile(cx + dx, cz + dz, tuning.visual.flowersPerTile, tileCfg.tileSize, worldSeed + 7)) if (out(f.x, f.z) >= tuning.edge.thinEnd && !onPath(f)) flowers.push(f);
          for (const t of grassForTile(cx + dx, cz + dz, tuning.scenery.grassPerTile, tileCfg.tileSize, worldSeed + 29)) if (out(t.x, t.z) >= tuning.edge.thinEnd && !onPath(t)) grass.push(t);
          // A little grass under the trees, and the glades thick with grass and wildflowers.
          // (Never inside the cottage, the ruin or the shelter.)
          for (const t of grassForTile(cx + dx, cz + dz, tuning.explore.forestGrassPerTile, tileCfg.tileSize, worldSeed + 23)) if (out(t.x, t.z) < tuning.edge.thinEnd && !onPath(t) && !insideFind(finds, t.x, t.z)) grass.push(t);
          for (const t of grassForTile(cx + dx, cz + dz, tuning.explore.gladeGrassPerTile, tileCfg.tileSize, worldSeed + 31)) if (gladeAt(map, t.x, t.z) && !onPath(t) && !insideFind(finds, t.x, t.z)) grass.push(t);
          for (const f of flowersForTile(cx + dx, cz + dz, tuning.explore.gladeFlowersPerTile, tileCfg.tileSize, worldSeed + 37)) if (gladeAt(map, f.x, f.z, -1) && !onPath(f) && !insideFind(finds, f.x, f.z)) flowers.push(f);
        }
      const near = (p: { x: number; z: number }) => Math.abs(p.x - x) < 1.5 * tileCfg.tileSize && Math.abs(p.z - z) < 1.5 * tileCfg.tileSize && !onPath(p);
      for (const t of banks.tufts) if (near(t)) grass.push(t);
      for (const f of banks.ferns) if (near(f) && treeAllowed(map, f, tuning)) cover.push(f);
      scenery.setCover(cover);
      scenery.setFlowers(flowers);
      scenery.setGrass(grass);
      return;
    }
    // How far out a place is towards the meadow along the way out; null deep in the journey's forest.
    const out = edge ? (px: number, pz: number) => along(edge!, px, pz) : null;
    trees = thinTrees(treesAround(x, z, tileCfg, 1, worldSeed), edge, tuning);
    scenery.setTrees(trees, edge ? horizonTrees(edge, tuning) : []);
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        for (const c of coverForTile(cx + dx, cz + dz, tuning.scenery.cover, tileCfg.tileSize, tileCfg.clearingRadius)) {
          if (!out || c.r < keepFraction(out(c.x, c.z), tuning)) cover.push(c);
        }
        if (!out) continue;
        for (const f of flowersForTile(cx + dx, cz + dz, tuning.visual.flowersPerTile, tileCfg.tileSize)) {
          if (out(f.x, f.z) >= tuning.edge.thinEnd) flowers.push(f);
        }
        for (const t of grassForTile(cx + dx, cz + dz, tuning.scenery.grassPerTile, tileCfg.tileSize)) {
          if (out(t.x, t.z) >= tuning.edge.thinEnd) grass.push(t);
        }
      }
    scenery.setCover(cover);
    scenery.setFlowers(flowers);
    scenery.setGrass(grass);
  };
  refreshTiles(camera.position.x, camera.position.z);

  engine.runRenderLoop(() => {
    if (!(menuPaused || rotatePaused || readingPaused)) {
      const frameSeconds = engine.getDeltaTime() / 1000;
      const dt = Math.min(frameSeconds, 0.1);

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
      totalWalked += movedNow;
      hud.movementHint(!options.preview && phase !== "field" && elapsed >= tuning.controls.idleHintSeconds && totalWalked < tuning.controls.hintWalkedMetres, touch);
      walked += movedNow;
      // Wading through the brook: the eyes dip a little into its channel (not on a bridge).
      const wade = wadingDepth(pose);
      // Head bob: the eyes dip with each step and the view rocks a little from side to side, easing in and out with walking.
      // Only height and roll change (never the position the player steers by); off for people who ask to reduce motion.
      const bob = tuning.controls.headBob;
      bobSteps += movedNow / strideMetres(tuning.scenery.footsteps.strideMetres, running);
      bobAmount += ((movedNow > 0.003 && !reducedNow() ? 1 : 0) - bobAmount) * Math.min(1, dt * 6);
      const bobScale = bobAmount * (running ? bob.runFactor : 1);
      camera.position.y = eyeHeight - wade - bob.vertical * bobScale * (0.5 + 0.5 * Math.cos(2 * Math.PI * bobSteps));
      camera.rotation.z = ((bob.rollDegrees * Math.PI) / 180) * bobScale * Math.sin(Math.PI * bobSteps);
      const stride = strideMetres(tuning.scenery.footsteps.strideMetres, running);
      if (walked >= stride) {
        walked = 0;
        // In the water itself (not just down its bank, nor on a bridge), steps splash.
        const splash = wadingDepth(pose) > 0 && !!exploreMap?.stream && streamDistance(exploreMap.stream, pose.x, pose.z, tuning) < 0;
        audio.footstep(splash ? "water" : fieldAmount > 0.5 ? "grass" : "leaves", running, exploreMode ? tuning.explore.footstepScale : 1);
        if (presenceFigure.state.present) watcher.playerStep(state.distress, state.intensity.escalationSpeed);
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
      if (exploreMode) {
        // Nothing frightening: Distress stays at nothing and the light is full.
        state.distress = 0;
        state.light = 100;
      }
      if (wildlife && wildModels) {
        wildlife.update(dt, pose, wildWorld(), fieldAmount < 0.5);
        for (const a of wildlife.animals) wildModels[a.kind].update(dt, a);
      }
      if (exploreMap?.stream && streamMeshes) {
        // The brook: its surface flows, and its sound comes from the nearest bit of water, fading with distance.
        streamMeshes.update(dt, reducedNow());
        const st = tuning.explore.stream;
        const hear = (d: number) => Math.max(0, Math.min(1, 1 - (d - 6) / (st.hearMetres - 6)));
        const near = nearestOnStream(exploreMap.stream, pose.x, pose.z);
        audio.setWater({ x: near.x, z: near.z, volume: Number.isFinite(near.d) ? st.brookVolume * hear(near.d) : 0 });
      }
      if (findMeshes && findCard) {
        // Walk up to a find and its words show; walk on and they fade.
        findMeshes.update(pose.x, pose.z);
        const now = readingFind(finds, pose.x, pose.z, reading, tuning);
        if (now !== reading) {
          reading = now;
          if (!now) closedFind = null; // walked away: next time it shows again
          findCard.show(now && now !== closedFind ? now : null);
        }
      }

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
      // The watcher: a presence just off to the side and behind, on its own rhythm growing with Distress; mostly heard (its steps
      // falling in with the player's, its breathing), glimpsed only on a quick turn.
      const figuresBusy = presenceFigure.state.visible || apparitionFigure.state.visible;
      const watcherInput = { distress: state.distress, helped: state.helped, field: fieldAmount, escalation: state.intensity.escalationSpeed, busy: figuresBusy };
      const watcherOff = options.preview || exploreMode || state.age < tuning.orientation.seconds || (anxietyEnd && anxietyEnd.started) || reducedNow();
      const visit = watcherOff ? null : watcher.update(dt, watcherInput);
      if (visit) presenceFigure.show(visit);
      // The apparition: a figure glimpsed in the distance among the trees, ahead and off to one side; never at the same time as the presence.
      const seenAt = watcherOff || visit ? null : apparition.update(dt, watcherInput);
      if (seenAt !== null) {
        const spot = apparitionFigure.showApparition(trees, presenceRng, seenAt);
        audio.music.cues.push({ text: "a figure among the trees", bearing: Math.atan2(spot.x - pose.x, spot.z - pose.z) });
      }
      apparitionFigure.update(dt, camera.rotation.y, reducedNow(), fieldAmount < 0.3 && state.helped < 3, presenceStrength * apparition.strength(state.distress));
      if (!presenceFigure.state.present) watcher.stop();
      else if (watcher.breathe(dt, state.distress, state.intensity.escalationSpeed)) {
        const { x, z } = presenceFigure.state.spot;
        if (audio.presenceBreath(x, z, watcher.breathVolume(state.distress) * presenceStrength)) audio.music.cues.push({ text: "someone breathing", bearing: Math.atan2(x - pose.x, z - pose.z) });
      }
      for (let n = watcher.dueSteps(); n > 0; n--) {
        const { x, z } = presenceFigure.state.spot;
        audio.followerStep(x, z, watcher.stepVolume(state.distress) * presenceStrength);
        if (!followerCued) {
          followerCued = true;
          audio.music.cues.push({ text: "footsteps, with yours", bearing: Math.atan2(x - pose.x, z - pose.z) });
        }
      }
      if (!presenceFigure.state.visible) followerCued = false;
      presenceFigure.update(dt, camera.rotation.y, reducedNow(), fieldAmount < 0.3 && state.helped < 3, presenceStrength * watcher.strength(state.distress));

      // The way out: once the exit unlocks, the edge appears ahead along the guides' path.
      if (!edge && !exploreMode && state.exitUnlocked) {
        // The guides have been leading along one way all along; the edge appears ahead on it.
        edge = enterEdge(state, guides, pose);
        phase = "edge";
        audio.voices.setSilent(true); // the meadow has no voices (see VoiceDirector.setSilent)
        refreshTiles(pose.x, pose.z, true);
      }
      const distanceOut = exploreMap ? mapOut(exploreMap, pose.x, pose.z, tuning) : edge ? along(edge, pose.x, pose.z) : 0;
      // Explore: in the meadow or back in the trees, as the player wanders.
      if (exploreMode) phase = inField(distanceOut, tuning) ? "field" : "forest";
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
      if (phase === "forest" && !options.preview && !exploreMode) {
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
      if (exploreMode) birdEverySeconds = tuning.explore.birdEverySeconds; // a daytime wood is full of birds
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
        atmosphere: { distress: state.distress, light: state.light, rabbit: state.rabbitFactor, harmony: state.harmony, field: fieldAmount, hope: Math.max(hopeAmount, fieldAmount), maxBpm: state.intensity.maxHeartbeatBpm, day: exploreMode ? 1 : 0 },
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
        const lines = cueLines.slice(-1).map((c) => c.html).join("") + audio.voices.emitters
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
      hopeAmount = smooth(hopeAmount, edge || exploreMode ? 1 : 0, dt, tuning.visual.hopeRampSeconds); // explore: the happy music from the start
      fieldAmount = smooth(fieldAmount, edge || exploreMode ? fieldMix(distanceOut, tuning) : 0, dt, tuning.visual.fieldRampSeconds);
      visBrightness = smooth(visBrightness, settings.brightness, dt, tuning.visual.brightnessRampSeconds);
      const vis = visualParams({ distress: visDistress, light: visLight, rabbit: state.rabbitFactor, sync: state.harmony, field: fieldAmount, brightness: dev.brightness * visBrightness, day: exploreMode ? 1 : 0 }, tuning);
      scene.fogDensity = vis.fogDensity;
      scene.fogColor.copyFromFloats(...vis.sky);
      scene.clearColor.copyFromFloats(...vis.sky, 1);
      light.intensity = vis.ambient;
      scenery.update(pose.x, pose.z, fieldAmount, vis.ground, false, exploreMode ? 1 : 0);
      scenery.animate(dt, visLight, fieldAmount);

      // Stillness blur and tunnel vision, always smoothed, stepped down on slow devices.
      // The continuous disturbances rise and fall slowly (each on its own long rhythm, never below two thirds), so they are felt in waves
      // and not as a constant wash. Distress still sets how strong they are.
      const swell = (i: number) => 0.66 + 0.34 * (0.5 + 0.5 * Math.sin((2 * Math.PI * elapsed) / tuning.presence.swellSeconds[i] + i * 2.1));
      blurAmount = smooth(blurAmount, exploreMode ? 0 : blurTarget(state.distress, state.stillSeconds, state.intensity, tuning) * swell(0) * (1 - tuning.guides.support.blurClear * state.supportFactor), dt, tuning.visual.blurRampSeconds);
      vignetteAmount = smooth(vignetteAmount, exploreMode ? 0 : vignetteTarget(state.distress, tuning), dt, tuning.visual.blurRampSeconds);
      const level = governor.update(frameSeconds);
      if (level !== qualityLevel) {
        qualityLevel = level;
        scenery.setQuality(level);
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

      diagnosticTimer -= dt;
      if (options.devPanel && diagnosticTimer <= 0) {
        diagnosticTimer = tuning.quality.diagnosticSeconds;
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
        dev.readout.sound = Object.entries({ ...audio.music.levels(), ...audio.waterLevels }).filter(([, v]) => v > 0.005).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(", ") || "only footsteps and birds";
        if (exploreMap && wildlife) {
          const e = dev.explore;
          e.fromStart = Math.hypot(pose.x, pose.z);
          e.toMeadow = edgeRadius(exploreMap, pose.x, pose.z) - e.fromStart;
          e.path = pathDistance(exploreMap, pose.x, pose.z);
          e.glade = gladeAt(exploreMap, pose.x, pose.z) ? "in a glade" : "-";
          e.animals = wildlife.animals.filter((a) => a.visible).map((a) => `${a.kind} ${Math.hypot(a.x - pose.x, a.z - pose.z).toFixed(0)} m (${a.phase})`).join("\n") || "none about";
          e.nextAnimal = wildlife.nextIn;
          e.finds = `${foundIds.size} of ${finds.length} read, ${findMeshes?.modelsLoaded ?? 0} models` + (reading ? `, reading "${reading.text.title}"` : "");
          dev.readout.animals = WILD_KINDS.filter((k) => wildModels?.[k].usingPremade).length;
        }
      }
    }
    // Menus and reading panels hold the forest still; avoid spending GPU time on unchanged frames behind them.
    if (!(menuPaused || rotatePaused || readingPaused)) scene.render();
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
