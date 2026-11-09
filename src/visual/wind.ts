/**
 * Wind sway for crowns and grass: a vertex-shader plugin for Babylon's StandardMaterial, so the
 * movement costs the CPU nothing (one shared time value). The higher a vertex is above its base, the
 * more it sways, so trunks stand still and tops move. Amplitude drops for people who ask their device
 * to reduce motion (GDD: accessibility).
 */
import { MaterialPluginBase } from "@babylonjs/core/Materials/materialPluginBase";
import type { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial";
import type { UniformBuffer } from "@babylonjs/core/Materials/uniformBuffer";

/** Shared across every material using the plugin: one clock for the whole wind. */
export const windState = { time: 0, strength: 1 };

export class WindPlugin extends MaterialPluginBase {
  private on = true;

  /**
   * `amount` is metres of sway per metre of height at full strength (grass, ferns, flowers). With `tree` it is metres per
   * square metre of height instead: the whole tree, trunk and crown alike, bends from its foot, ever more towards the top,
   * and neighbours sway together as the gusts roll through, so the trunk never parts from its crown.
   */
  constructor(material: StandardMaterial, private readonly amount: number, private readonly speed: number, private readonly tree = false) {
    super(material, "Wind", 200, { WIND: false, WIND_TREE: false });
    this._enable(true);
  }

  prepareDefines(defines: Record<string, unknown>): void {
    defines.WIND = this.on;
    defines.WIND_TREE = this.tree;
  }

  getUniforms() {
    return {
      ubo: [{ name: "windParams", size: 3, type: "vec3" }],
      vertex: "uniform vec3 windParams;",
    };
  }

  bindForSubMesh(uniformBuffer: UniformBuffer): void {
    uniformBuffer.updateFloat3("windParams", windState.time * this.speed, this.amount * windState.strength, 0);
  }

  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "vertex") return null;
    return {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        #ifdef WIND
        #ifdef WIND_TREE
        float treeHeight = max(worldPos.y, 0.0);
        float treeBend = treeHeight * treeHeight * windParams.y;
        vec2 treeFoot = finalWorld[3].xz;
        float treePhase = windParams.x + treeFoot.x * 0.035 + treeFoot.y * 0.025;
        float treeGust = sin(treePhase) + 0.5 * sin(treePhase * 2.3 + 1.7) + 0.2 * sin(windParams.x * 3.3 + treeFoot.x * 0.4);
        worldPos.x += treeGust * treeBend;
        worldPos.z += (cos(treePhase * 0.8 + 0.6) + 0.4 * sin(treePhase * 1.9)) * treeBend * 0.7;
        #else
        float windHeight = max(positionUpdated.y, 0.0);
        float windPhase = windParams.x + worldPos.x * 0.11 + worldPos.z * 0.07;
        worldPos.x += (sin(windPhase) + 0.5 * sin(windPhase * 2.3 + 1.7)) * windHeight * windParams.y;
        worldPos.z += (cos(windPhase * 0.8 + 0.6) + 0.4 * sin(windPhase * 1.9)) * windHeight * windParams.y * 0.7;
        #endif
        #endif
      `,
    };
  }
}

/**
 * Wing beats for the meadow's butterflies and birds: a vertex-shader plugin that lifts the wing tips (the further out along the
 * span, the more) in time, so the mesh stays one flat shape and the CPU does nothing. Each animal's phase comes from where it is,
 * so they do not all beat together. `burst` (0 to 1) makes the beats come in bouts with gliding between, as a bird's do.
 */
export class FlapPlugin extends MaterialPluginBase {
  private on = true;
  private bursty = false;

  /** `amount` is how far a tip rises per unit of distance from the body; `speed` is radians a second; `bursts` makes it beat then glide. */
  constructor(material: StandardMaterial, private readonly amount: number, private readonly speed: number, bursts: boolean) {
    super(material, "Flap", 201, { FLAP: false, FLAP_BURSTS: false });
    this.bursty = bursts;
    this._enable(true);
  }

  prepareDefines(defines: Record<string, unknown>): void {
    defines.FLAP = this.on;
    defines.FLAP_BURSTS = this.bursty;
  }

  getUniforms() {
    return { ubo: [{ name: "flapParams", size: 3, type: "vec3" }], vertex: "uniform vec3 flapParams;" };
  }

  bindForSubMesh(uniformBuffer: UniformBuffer): void {
    // Reduced motion: the wings hold still (the animal drifts), as the rest of the meadow's motion is softened.
    uniformBuffer.updateFloat3("flapParams", windState.time * this.speed, this.amount * (windState.strength < 0.5 ? 0.15 : 1), windState.time);
  }

  getCustomCode(shaderType: string): Record<string, string> | null {
    if (shaderType !== "vertex") return null;
    return {
      CUSTOM_VERTEX_UPDATE_WORLDPOS: `
        #ifdef FLAP
        float flapSize = length(finalWorld[0].xyz);
        float flapPhase = finalWorld[3].x * 0.7 + finalWorld[3].z * 0.9;
        float flapAmp = flapParams.y;
        #ifdef FLAP_BURSTS
        flapAmp *= smoothstep(-0.2, 0.5, sin(flapParams.z * 0.35 + flapPhase * 0.6));
        #endif
        worldPos.y += abs(positionUpdated.x) * flapSize * flapAmp * sin(flapParams.x + flapPhase);
        #endif
      `,
    };
  }
}
