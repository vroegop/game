import type { Vector3 } from 'three';
import { Color, Mesh, PlaneGeometry, ShaderMaterial } from 'three';
import type { BoatId } from '../../core/data';
import { angleDelta, clamp } from '../../core/math';
import { frame, shaderTime, smooth } from '../engine/frame';
import { NOISE } from '../engine/land';
import type { Stage } from '../engine/stage';
import { palette } from '../palette';

/** Just above the sea, which lies at -0.55. */
const LEVEL = -0.525;
/** The picture reaches this far around the boat, and further behind it for the wake. */
const SIZE = { across: 16, ahead: 8, behind: 26 } as const;
/** At this speed the wake is as long as it gets. */
const FULL_SPEED = 7;
/** Half the width of the hull in the water, where it ends, and where it starts to get narrow. */
const HULLS: Record<BoatId, { half: number; stern: number; bow: number; taper: number }> = {
  raft: { half: 1.5, stern: -2.2, bow: 2.2, taper: 0 },
  sailboat: { half: 1.25, stern: -2.55, bow: 3.7, taper: 1 },
  brig: { half: 1.56, stern: -3.2, bow: 4.65, taper: 1 },
};

/** What a boat does to the water: a shadow under the hull, foam around it, and a wake. One flat square. */
export class HullWater {
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  private bend = 0;
  private last = 0;

  constructor(stage: Stage) {
    const { deep, foam } = palette.homeSea;
    const length = SIZE.ahead + SIZE.behind;
    const shape = new PlaneGeometry(SIZE.across, length);
    shape.rotateX(-Math.PI / 2).translate(0, 0, SIZE.ahead - length / 2);
    this.mesh = new Mesh(
      shape,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
          ...stage.land?.uniforms,
          uTime: shaderTime,
          deep: { value: new Color(deep) },
          foam: { value: new Color(foam) },
          /** Half its width, stern, bow and how pointed it is. */
          uHull: { value: [1, -1, 1, 0] },
          uPace: { value: 0 },
          uBend: { value: 0 },
        },
        vertexShader: `
          varying vec2 vAt, vWorld;
          varying float vFar;
          void main() {
            vAt = position.xz;
            vec4 p = modelMatrix * vec4(position, 1.);
            vWorld = p.xz;
            p = viewMatrix * p;
            vFar = -p.z;
            gl_Position = projectionMatrix * p;
          }`,
        fragmentShader: `
          uniform float uTime, uPace, uBend;
          uniform float uHull[4];
          uniform vec3 light, deep, foam, fogColor;
          uniform vec2 fogRange;
          varying vec2 vAt, vWorld;
          varying float vFar;
          ${NOISE}
          void main() {
            float behind = max(0., uHull[1] - vAt.y);
            // The wake shows where the boat came from.
            vec2 p = vec2(vAt.x - uBend * behind * behind, vAt.y);
            float n = noise(vWorld * 1.9 + uTime * .3), m = noise(vWorld * 4.2 - uTime * .5);
            // How far this is from the hull.
            float along = clamp((p.y - .4) / (uHull[2] - .4), 0., 1.);
            float half_ = uHull[0] * (1. - uHull[3] * along * along * .95);
            vec2 q = vec2(abs(p.x) - half_, max(p.y - uHull[2], uHull[1] - p.y));
            float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.);
            float shade = .5 * (1. - smoothstep(-.1, .9, d));
            // Little waves that touch the hull, wider at speed.
            float lap = .13 + .07 * sin(uTime * 1.7 + vWorld.x) + .22 * uPace;
            float ring = 1. - smoothstep(lap, lap + .1, d + (n - .5) * .3);
            float out_ = fract(uTime * .22);
            float second = (1. - smoothstep(.04, .1, abs(d - .25 - out_ * 1.1 - (n - .5) * .35))) * (1. - out_) * .5;
            second *= smoothstep(.35, .55, m) * (1. - uPace);
            // Two lines that run apart from the stern, and rough water between them.
            float reach = 1. - smoothstep(.15, 1., behind / (3. + 21. * uPace));
            float side = uHull[0] * .9 + behind * .17;
            float thick = .16 + .035 * behind;
            float line = 1. - smoothstep(thick * .5, thick, abs(abs(p.x) - side + (n - .5) * .5));
            float rough = (1. - smoothstep(side * .55, side, abs(p.x))) * smoothstep(.5, .66, n * .5 + m * .5 + .12 * reach);
            float wake = step(.001, behind) * reach * uPace * max(line * smoothstep(.2, .5, m + .25 * reach), rough * .75);
            float white = clamp(max(max(ring * .9, second), wake), 0., 1.);
            vec3 c = mix(deep * .55, foam, white) * light;
            c = mix(c, fogColor, smoothstep(fogRange.x, fogRange.y, vFar));
            gl_FragColor = vec4(c, max(white, shade));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    );
    // After the river and the sea, and never cut off by the ripples of fish.
    this.mesh.renderOrder = -1;
  }

  follow(id: BoatId, { x, z }: Vector3, yaw: number, speed: number): void {
    const { position, rotation, material } = this.mesh;
    const { half, stern, bow, taper } = HULLS[id];
    position.set(x, LEVEL, z);
    rotation.y = yaw;
    const { uHull, uPace, uBend } = material.uniforms;
    const hull = uHull!.value as number[];
    hull[0] = half;
    hull[1] = stern;
    hull[2] = bow;
    hull[3] = taper;
    const pace = clamp(speed / FULL_SPEED, 0, 1);
    uPace!.value += (pace - uPace!.value) * smooth(4);
    // How far the course turns per pace.
    const turned = angleDelta(this.last, yaw) / Math.max(0.001, frame.delta);
    this.last = yaw;
    const bend = speed > 1 ? Math.max(-0.04, Math.min(0.04, turned / speed / 2)) : 0;
    this.bend += (bend - this.bend) * smooth(3);
    uBend!.value = this.bend;
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
