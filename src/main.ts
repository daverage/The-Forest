/**
 * Engine boot, scene creation and the game loop (GDD: Architecture).
 * Systems live in their own folders (player/, audio/, visual/, world/); this
 * file only wires them together.
 */
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Matrix, Quaternion, Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { CreateSphere } from "@babylonjs/core/Meshes/Builders/sphereBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { FreeCameraMouseInput } from "@babylonjs/core/Cameras/Inputs/freeCameraMouseInput";
import "@babylonjs/core/Meshes/thinInstanceMesh";

import { StateModel, type GuideId } from "./state/StateModel";
import tuning from "./state/tuning.json";
import { INTENSITY_PRESETS, capForPlatform, type IntensityName, type Platform } from "./state/intensity";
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
import { along, fieldMix, inField, thinTrees, type EdgeLine } from "./world/edge";
import { visualParams } from "./visual/VisualDirector";
import { createHud } from "./ui/hud";
import { watchOrientation } from "./ui/orientation";
import type { DevParams } from "./ui/devPanel";
import { showTitle, type BeginOptions } from "./ui/title";

const canvas = document.getElementById("scene") as HTMLCanvasElement;
const engine = new Engine(canvas, true, { stencil: false, audioEngine: false });

const tileCfg: TileConfig = {
  tileSize: tuning.world.tileSize,
  treesPerTile: tuning.world.treesPerTile,
  clearingRadius: 3,
};

function createForest() {
  const scene = new Scene(engine);
  const v = tuning.visual;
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

  const groundMat = new StandardMaterial("ground", scene);
  groundMat.diffuseColor = Color3.FromArray(v.groundColor);
  groundMat.specularColor = Color3.Black();
  // Flat colour, so the plane can follow the player without any visible sliding.
  const ground = CreateGround("ground", { width: 400, height: 400 }, scene);
  ground.material = groundMat;

  // Grey-box trunks as thin instances: one draw call (GDD: Performance budget).
  const barkMat = new StandardMaterial("bark", scene);
  barkMat.diffuseColor = Color3.FromArray(v.trunkColor);
  barkMat.specularColor = Color3.Black();
  const trunk = CreateCylinder("trunk", { height: tuning.world.trunkHeight, diameter: tuning.world.trunkRadius * 2, tessellation: 8 }, scene);
  trunk.material = barkMat;
  trunk.alwaysSelectAsActiveMesh = true; // instances are spread far from the base mesh

  const setTrees = (trees: readonly Tree[]) => {
    const matrices = new Float32Array(trees.length * 16);
    const q = Quaternion.Identity();
    trees.forEach((t, i) => {
      Matrix.Compose(new Vector3(t.scale, 1, t.scale), q, new Vector3(t.x, tuning.world.trunkHeight / 2, t.z)).copyToArray(matrices, i * 16);
    });
    trunk.thinInstanceSetBuffer("matrix", matrices, 16, true);
  };

  // Wildflowers for the meadow: tiny thin instances with a colour each.
  const flowerMat = new StandardMaterial("flower", scene);
  flowerMat.diffuseColor = Color3.White();
  flowerMat.emissiveColor = new Color3(0.25, 0.25, 0.25);
  flowerMat.specularColor = Color3.Black();
  const flower = CreateSphere("flower", { diameter: 0.18, segments: 4 }, scene);
  flower.material = flowerMat;
  flower.alwaysSelectAsActiveMesh = true;
  flower.setEnabled(false);
  const palette = [[1, 0.9, 0.3], [1, 1, 1], [1, 0.6, 0.75], [0.75, 0.65, 1], [1, 0.6, 0.3]];
  const setFlowers = (flowers: readonly Flower[]) => {
    flower.setEnabled(flowers.length > 0);
    if (flowers.length === 0) return;
    const matrices = new Float32Array(flowers.length * 16);
    const colors = new Float32Array(flowers.length * 4);
    const q = Quaternion.Identity();
    flowers.forEach((f, i) => {
      Matrix.Compose(new Vector3(f.size, f.size, f.size), q, new Vector3(f.x, 0.14 * f.size, f.z)).copyToArray(matrices, i * 16);
      const c = palette[Math.floor(f.hue * palette.length) % palette.length];
      colors.set([c[0], c[1], c[2], 1], i * 4);
    });
    flower.thinInstanceSetBuffer("matrix", matrices, 16, true);
    flower.thinInstanceSetBuffer("color", colors, 4, true);
  };

  return { scene, camera, light, ground, groundMat, setTrees, setFlowers };
}

async function start(options: BeginOptions): Promise<void> {
  const ui = document.getElementById("ui")!;
  // Phones cap voices at 4 whatever the intensity (GDD: Audio, Mobile limits).
  const platform: Platform = window.matchMedia("(pointer: coarse)").matches ? "mobile" : "desktop";
  const intensityFor = (name: IntensityName) =>
    capForPlatform(INTENSITY_PRESETS[name], platform, tuning.audio.maxVoicesMobile);

  // Building the sound takes a moment (it is all made in code), so say so.
  ui.innerHTML = '<section class="panel"><p>Preparing the forest…</p></section>';
  const { scene, camera, light, ground, groundMat, setTrees, setFlowers } = createForest();
  const state = new StateModel(intensityFor(options.intensity));
  const audio = new AudioDirector(state.intensity, tuning, platform === "mobile");
  // The start button is the user gesture that unlocks Web Audio (GDD: Mobile limits).
  await audio.init(camera);
  ui.innerHTML = "";
  const gaze = new GazeChecker(tuning);
  const inputs = new InputSources(canvas, tuning);
  const stamina = new Stamina(tuning);
  const postFx = new PostFX(scene, camera, tuning);
  const governor = new QualityGovernor(tuning);

  // The guides: rabbit first, then the deer a minute later, then the fox (GDD: How guides appear).
  const guides = new GuideDirector(tuning, state.intensity, Math.random);
  const guideHeight = { rabbit: tuning.guides.rabbit.height, deer: tuning.guides.deer.height, support: tuning.guides.support.height };
  const models = Object.fromEntries(GUIDE_ORDER.map((id) => [id, new GuideModel(scene, id, guideHeight[id], tuning.beacon)])) as Record<GuideId, GuideModel>;
  const pulse = new PulseSync(tuning.visual.pulseSeconds);
  const beacon = new Beacon(tuning);
  let elapsed = 0;
  let blurAmount = 0;
  let vignetteAmount = 0;
  let qualityLevel = 0;
  // Visuals follow smoothed copies, so nothing changes faster than about a second.
  let visDistress = 0;
  let visLight = 0;
  let fieldAmount = 0;
  // The way out: set when the exit unlocks (GDD: phases 5 and 6).
  let edge: EdgeLine | null = null;
  let phase: "forest" | "edge" | "field" = "forest";
  let fieldSeconds = 0;

  let dragging = false;
  let menuPaused = false;
  let rotatePaused = false;
  const applyPause = () => {
    const paused = menuPaused || rotatePaused;
    audio.setPaused(paused);
    if (paused) inputs.reset();
  };
  canvas.addEventListener("pointerdown", () => (dragging = true));
  window.addEventListener("pointerup", () => (dragging = false));
  const pitchLimit = (tuning.controls.pitchLimitDegrees * Math.PI) / 180;

  const hud = createHud(ui, {
    onFinish: () => {
      menuPaused = true;
      audio.stopAll();
      engine.stopRenderLoop();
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
      menuPaused = true;
      audio.stopAll();
      engine.stopRenderLoop();
    },
  });
  watchOrientation(ui, {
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
    readout: { distress: 0, light: 0, voices: 0, stamina: 1, guides: "none yet", phase: "forest", harmony: 0, spread: 0, next: "", beacon: 0, bpm: 0, voiceFiles: 0, ambFiles: 0, fps: 0, quality: 0 },
  };
  if (import.meta.env.DEV || options.devPanel) {
    const { createDevPanel } = await import("./ui/devPanel");
    createDevPanel(
      dev,
      (name) => {
        state.intensity = intensityFor(name);
        audio.setIntensity(state.intensity);
      },
      {
        summonNextGuide: () => {
          guides.summonNext({ x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y });
        },
        skipToTheWayOut: () => {
          // Testing shortcut: Light full, every guide counted as followed, hold time served.
          state.light = 100;
          state.exitHoldSeconds = tuning.exit.holdSeconds + 1;
          for (const id of GUIDE_ORDER) state.everFollowed.add(id);
          state.harmony = 1;
        },
      },
    );
    (window as unknown as { __forest: unknown }).__forest = { state, audio, dev, camera, guides, stamina, tuning, debug: () => ({ blurAmount, vignetteAmount, qualityLevel, phase, edge, fieldAmount, visLight }) };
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
    setTrees(trees);
    const flowers: Flower[] = [];
    if (edge) {
      const cx = tileOf(x, tileCfg.tileSize);
      const cz = tileOf(z, tileCfg.tileSize);
      for (let dx = -1; dx <= 1; dx++)
        for (let dz = -1; dz <= 1; dz++)
          for (const f of flowersForTile(cx + dx, cz + dz, tuning.visual.flowersPerTile, tileCfg.tileSize)) {
            if (along(edge, f.x, f.z) >= tuning.edge.thinEnd) flowers.push(f);
          }
    }
    setFlowers(flowers);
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
      stepPlayer(pose, { ...input, run: running }, dt, turnDegPerSecond, tuning);
      resolveTrunks(pose, trees, tuning.world.trunkRadius, tuning.world.playerRadius);
      camera.position.x = pose.x;
      camera.position.z = pose.z;
      camera.rotation.y = pose.yaw;
      refreshTiles(pose.x, pose.z);
      ground.position.x = pose.x;
      ground.position.z = pose.z;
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
      state.update({ dt, moving, running, chases: chased.length, following });

      // The way out: once the exit unlocks, the edge appears ahead along the guides' path.
      if (!edge && state.exitUnlocked) {
        // The guides have been leading along one way all along; the edge appears ahead on it.
        edge = { ox: pose.x, oz: pose.z, heading: guides.pathHeading };
        phase = "edge";
        state.settleTarget = tuning.edge.distressAtEdge;
        state.lightLocked = true;
        audio.voices.setMurmur(true);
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

      const guideAudio: Partial<Record<GuideId, { x: number; y: number; z: number; alpha: number }>> = {};
      for (const id of GUIDE_ORDER) {
        const g = guides.guides[id];
        if (g.visible) guideAudio[id] = { x: g.x, y: guideHeight[id], z: g.z, alpha: g.alpha };
      }
      let birdEverySeconds: number | null = null;
      if (phase === "field") birdEverySeconds = 2.5;
      else if (fieldAmount > 0.3) birdEverySeconds = 4;
      else if (state.supportFactor > 0) birdEverySeconds = tuning.guides.support.chirpEverySeconds * (1 + 1.3 * (1 - state.supportFactor));
      audio.update(dt, listener, state.distress, {
        running,
        voiceReduction: state.voiceReduction,
        guides: guideAudio,
        birdEverySeconds,
        harmony: state.harmony,
        beacon: help,
        atmosphere: { distress: state.distress, light: state.light, rabbit: state.rabbitFactor, harmony: state.harmony, field: fieldAmount, maxBpm: state.intensity.maxHeartbeatBpm },
        gains: dev.mix,
      });

      // Visuals: Distress darkens, Light pushes the fog back and warms the sky, the rabbit thins
      // the fog, and the meadow is the brightest place. All smoothed.
      visDistress = smooth(visDistress, state.distress, dt, tuning.visual.blurRampSeconds);
      visLight = smooth(visLight, state.light, dt, tuning.visual.lightRampSeconds);
      fieldAmount = smooth(fieldAmount, edge ? fieldMix(distanceOut, tuning) : 0, dt, tuning.visual.fieldRampSeconds);
      const vis = visualParams({ distress: visDistress, light: visLight, rabbit: state.rabbitFactor, sync: state.harmony, field: fieldAmount, brightness: dev.brightness }, tuning);
      scene.fogDensity = vis.fogDensity;
      scene.fogColor = new Color3(...vis.sky);
      scene.clearColor = new Color4(...vis.sky, 1);
      light.intensity = vis.ambient;
      groundMat.diffuseColor.copyFromFloats(...vis.ground);

      // Stillness blur and tunnel vision, always smoothed, stepped down on slow devices.
      blurAmount = smooth(blurAmount, blurTarget(state.distress, state.stillSeconds, state.intensity, tuning) * (1 - tuning.guides.support.blurClear * state.supportFactor), dt, tuning.visual.blurRampSeconds);
      vignetteAmount = smooth(vignetteAmount, vignetteTarget(state.distress, tuning), dt, tuning.visual.blurRampSeconds);
      const level = governor.update(dt);
      if (level !== qualityLevel) {
        qualityLevel = level;
        if (level >= 2) engine.setHardwareScalingLevel(tuning.quality.lowResolutionScale);
      }
      postFx.apply(blurAmount, vignetteAmount, qualityLevel < 1);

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
      dev.readout.spread = guides.separation;
      dev.readout.fps = engine.getFps();
      dev.readout.quality = qualityLevel;
    }
    scene.render();
  });
}

window.addEventListener("resize", () => engine.resize());
showTitle(document.getElementById("ui")!, { onBegin: (options) => void start(options) });
