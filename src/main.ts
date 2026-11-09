/**
 * Engine boot, scene creation and audio unlock (GDD: Architecture).
 *
 * Milestone-0 skeleton: a grey-box foggy clearing with a WASD/mouse camera,
 * driven by the StateModel so fog already responds to Distress. Systems will
 * move into their own folders (player/, audio/, visual/, world/) as they grow.
 */
import { Engine } from "@babylonjs/core/Engines/engine";
import { Scene } from "@babylonjs/core/scene";
import { UniversalCamera } from "@babylonjs/core/Cameras/universalCamera";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color";
import { CreateGround } from "@babylonjs/core/Meshes/Builders/groundBuilder";
import { CreateCylinder } from "@babylonjs/core/Meshes/Builders/cylinderBuilder";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import { Matrix } from "@babylonjs/core/Maths/math.vector";
import { CreateAudioEngineAsync } from "@babylonjs/core/AudioV2/webAudio/webAudioEngine";
import "@babylonjs/core/Meshes/thinInstanceMesh";
import "@babylonjs/core/Collisions/collisionCoordinator";

import type { FreeCameraKeyboardMoveInput } from "@babylonjs/core/Cameras/Inputs/freeCameraKeyboardMoveInput";
import { StateModel, type GuideId } from "./state/StateModel";
import tuning from "./state/tuning.json";
import { INTENSITY_PRESETS } from "./state/intensity";
import { showTitle } from "./ui/title";

const canvas = document.getElementById("scene") as HTMLCanvasElement;
const engine = new Engine(canvas, true, { stencil: false, audioEngine: false });

function createForest(): { scene: Scene; camera: UniversalCamera } {
  const scene = new Scene(engine);
  const dusk = new Color3(0.08, 0.11, 0.12);
  scene.clearColor = Color4.FromColor3(dusk, 1);
  scene.fogMode = Scene.FOGMODE_EXP2;
  scene.fogColor = dusk;
  scene.collisionsEnabled = true;

  const camera = new UniversalCamera("player", new Vector3(0, 1.7, 0), scene);
  camera.fov = (70 * Math.PI) / 180;
  camera.minZ = 0.1;
  // Simple controls (default; GDD: Controls): up/down walk, left/right TURN
  // (no side-stepping), mouse drag to look with the cursor visible.
  const c = tuning.controls;
  camera.speed = 0.12;
  camera.angularSensibility = 3000;
  camera.keysUp = [38, 87]; // Up, W
  camera.keysDown = [40, 83]; // Down, S
  camera.keysLeft = [];
  camera.keysRight = [];
  const kb = camera.inputs.attached.keyboard as FreeCameraKeyboardMoveInput;
  kb.keysRotateLeft = [37, 65]; // Left, A
  kb.keysRotateRight = [39, 68]; // Right, D
  kb.rotationSpeed = (c.turnDegreesPerSecond * Math.PI) / 180;
  camera.checkCollisions = true;
  camera.applyGravity = false;
  camera.ellipsoid = new Vector3(0.4, 0.85, 0.4);
  camera.attachControl(canvas, true);

  new HemisphericLight("sky", new Vector3(0, 1, 0), scene).intensity = 0.6;

  const groundMat = new StandardMaterial("ground", scene);
  groundMat.diffuseColor = new Color3(0.12, 0.1, 0.08);
  groundMat.specularColor = Color3.Black();
  const ground = CreateGround("ground", { width: 120, height: 120 }, scene);
  ground.material = groundMat;

  // Grey-box trunks as thin instances: one draw call (GDD: Performance budget).
  const barkMat = new StandardMaterial("bark", scene);
  barkMat.diffuseColor = new Color3(0.18, 0.17, 0.16);
  barkMat.specularColor = Color3.Black();
  const trunk = CreateCylinder("trunk", { height: 12, diameter: 0.5, tessellation: 8 }, scene);
  trunk.material = barkMat;
  const matrices: number[] = [];
  for (let i = 0; i < 400; i++) {
    const x = (Math.random() - 0.5) * 110;
    const z = (Math.random() - 0.5) * 110;
    if (Math.hypot(x, z) < 3) continue;
    Matrix.Translation(x, 6, z).copyToArray(matrices, matrices.length);
  }
  trunk.thinInstanceSetBuffer("matrix", new Float32Array(matrices), 16);

  return { scene, camera };
}

async function start(): Promise<void> {
  // The start button is the user gesture that unlocks Web Audio (GDD: Mobile limits).
  const audio = await CreateAudioEngineAsync({ resumeOnInteraction: true });
  await audio.unlockAsync();

  const state = new StateModel(INTENSITY_PRESETS.standard);
  const { scene, camera } = createForest();
  const none = new Set<GuideId>();
  let last = camera.position.clone();
  let dragging = false;
  canvas.addEventListener("pointerdown", () => (dragging = true));
  window.addEventListener("pointerup", () => (dragging = false));
  const pitchLimit = (tuning.controls.pitchLimitDegrees * Math.PI) / 180;

  engine.runRenderLoop(() => {
    const dt = engine.getDeltaTime() / 1000;
    const moving = Vector3.DistanceSquared(camera.position, last) > 1e-6;
    last = camera.position.clone();

    // Keep the view near the horizon: clamp pitch, and drift back to level
    // when the player isn't dragging, so newcomers never end up staring at the ground.
    camera.rotation.x = Math.max(-pitchLimit, Math.min(pitchLimit, camera.rotation.x));
    if (!dragging) camera.rotation.x *= Math.exp(-dt * (3 / tuning.controls.pitchLevelSeconds));
    state.update({ dt, moving, running: false, chases: 0, following: none });

    // Placeholder VisualDirector: visibility 30 m at calm → 12 m at peak.
    const visibility = 30 - (18 * state.distress) / 100;
    scene.fogDensity = 2 / visibility;

    scene.render();
  });
}

window.addEventListener("resize", () => engine.resize());
showTitle(document.getElementById("ui")!, { onBegin: () => void start() });
