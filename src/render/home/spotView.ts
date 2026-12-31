import { Color, Mesh, PlaneGeometry, ShaderMaterial, Vector3 } from 'three';
import { CELL } from '../../core/data';
import type { Room } from '../../core/rules/grid';
import { clamp } from '../../core/math';
import { frame } from '../engine/frame';
import { sight, type Spot } from '../engine/sight';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Around the walls so much still shows, before it gets dark. */
const AROUND = 0.7;
/** From this part of the way to the dark it starts to fade. */
const CLEAR = 0.52;
/** Seconds until the world around is dark. */
const FALLS = 0.45;

/**
 * On a phone that is too slow for the whole picture, only the room that the hero is in shows, as if a lamp stood in
 * it. Once it is dark around the room, nothing there is drawn.
 */
export class SpotView implements View {
  private readonly stage: Stage;
  private readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private room: Room | null = null;
  private spot: Spot = { x: 0, y: 0, z: 0, r: 1 };
  private dark = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    const material = new ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uMiddle: { value: new Vector3() },
        uReach: { value: 1 },
        uDark: { value: 0 },
        uColor: { value: new Color(palette.indoors) },
      },
      vertexShader: `
        uniform vec3 uMiddle;
        uniform float uReach;
        varying vec2 vAt;
        void main() {
          vec4 middle = projectionMatrix * viewMatrix * vec4(uMiddle, 1.);
          vec2 size = uReach * vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
          vAt = (position.xy * middle.w - middle.xy) / size;
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: `
        uniform float uDark;
        uniform vec3 uColor;
        varying vec2 vAt;
        void main() {
          gl_FragColor = vec4(uColor, uDark * smoothstep(${CLEAR.toFixed(2)}, 1., length(vAt)));
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new Mesh(new PlaneGeometry(2, 2), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 100;
    this.mesh.visible = false;
    stage.root.add(this.mesh);
  }

  update(): void {
    const { stage, mesh } = this;
    const { home } = stage.game;
    const room = sight.light && home.playing && !home.builder.active && !stage.overview ? home.room : null;
    if (room && room !== this.room) this.spot = this.around(room);
    // From one room to the next it does not get light in between.
    this.room = room;
    this.dark = clamp(this.dark + (room ? 1 : -1) * (frame.delta / FALLS), 0, 1);
    sight.spot = this.dark === 1 ? this.spot : null;
    mesh.visible = this.dark > 0;
    const { x, y, z, r } = this.spot;
    const { uniforms } = mesh.material;
    (uniforms.uMiddle!.value as Vector3).set(x, y, z);
    uniforms.uReach!.value = r;
    uniforms.uDark!.value = this.dark;
  }
  private around({ squares }: Room): Spot {
    const middle = (i: 0 | 1) => {
      const all = squares.map((s) => s[i]);
      return (Math.min(...all) + Math.max(...all)) / 2;
    };
    const [x, z] = [middle(0), middle(1)];
    const wide = Math.max(...squares.map((s) => Math.hypot(s[0] - x, s[1] - z))) + CELL * Math.SQRT1_2;
    return { x, y: this.stage.heightAt(x, z) + 0.6, z, r: (wide + AROUND) / CLEAR };
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
