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

  /** `amount` is metres of sway per metre of height at full strength; `speed` scales the gusts. */
  constructor(material: StandardMaterial, private readonly amount: number, private readonly speed: number) {
    super(material, "Wind", 200, { WIND: false });
    this._enable(true);
  }

  prepareDefines(defines: Record<string, unknown>): void {
    defines.WIND = this.on;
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
        float windHeight = max(positionUpdated.y, 0.0);
        float windPhase = windParams.x + worldPos.x * 0.11 + worldPos.z * 0.07;
        worldPos.x += (sin(windPhase) + 0.5 * sin(windPhase * 2.3 + 1.7)) * windHeight * windParams.y;
        worldPos.z += (cos(windPhase * 0.8 + 0.6) + 0.4 * sin(windPhase * 1.9)) * windHeight * windParams.y * 0.7;
        #endif
      `,
    };
  }
}
