import {
  Color,
  DoubleSide,
  Euler,
  Group,
  type Mesh,
  Mesh as ThreeMesh,
  PlaneGeometry,
  ShaderMaterial,
  Vector3,
} from 'three';
import { Rng } from '../../core/rng';
import { shaderTime } from '../engine/frame';
import { palette } from '../palette';
import { block, shapes } from './block';

/** A stone of the arch that lies on the ground until the gate is repaired. */
interface LooseStone {
  mesh: Mesh;
  from: Vector3;
  fromTurn: Euler;
  to: Vector3;
  toTurn: Euler;
}

/** The stone arch of the gate. With `whole`, every stone is in place. */
export function arch(whole: boolean): { object: Group; loose: LooseStone[] } {
  const object = new Group();
  const rng = new Rng(8);
  const loose: LooseStone[] = [];
  const stone = (x: number, y: number, width: number, height: number, tilt = 0, lies = false) => {
    const mesh = block(object, shapes.box, {
      color: rng.pick(palette.stone),
      at: [x, y, 0],
      size: [width, height, rng.range(0.9, 1.02)],
      turn: [0, rng.range(-0.03, 0.03), tilt],
    });
    if (lies)
      loose.push({
        mesh,
        from: new Vector3(),
        fromTurn: new Euler(),
        to: mesh.position.clone(),
        toTurn: mesh.rotation.clone(),
      });
  };
  for (const side of [-1, 1]) {
    stone(side * 1.55, 0.2, 1.15, 0.42);
    stone(side * 1.5, 0.75, 0.82, 0.74);
    stone(side * 1.52, 1.45, 0.78, 0.7, 0, side > 0);
    stone(side * 1.48, 2.1, 0.76, 0.66, 0, true);
  }
  const top = 7;
  for (let i = 0; i < top; i++) {
    const angle = (Math.PI * (i + 0.5)) / top;
    stone(Math.cos(angle) * 1.5, 2.42 + Math.sin(angle) * 1.35, 0.72, 0.74, angle - Math.PI / 2, true);
  }
  loose.forEach((s, i) => {
    const angle = -0.5 + (i / (loose.length - 1)) * 4.2;
    s.from.set(Math.cos(angle) * rng.range(2.2, 3.2), 0.3, Math.sin(angle) * rng.range(1.7, 2.7));
    s.fromTurn.set(rng.range(0, 0.5), rng.range(0, 3), rng.range(0, 0.5));
    if (whole) return;
    s.mesh.position.copy(s.from);
    s.mesh.rotation.copy(s.fromTurn);
  });
  return { object, loose };
}

/** A swirl of light that fills the arch. `open` goes from 0 to 1.2. */
export function portal(colors: readonly [string, string], open: number) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    uniforms: {
      uTime: shaderTime,
      dark: { value: new Color(colors[0]) },
      bright: { value: new Color(colors[1]) },
      open: { value: open },
    },
    vertexShader: `
      varying vec2 vAt;
      void main() {
        vAt = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float uTime, open;
      uniform vec3 dark, bright;
      varying vec2 vAt;
      void main() {
        float body = vAt.y < .65 ? abs(vAt.x) / 1.25 : length((vAt - vec2(0., .65)) / vec2(1.25, 1.3));
        vec2 c = vAt - vec2(0., .1);
        float r = length(c), t = atan(c.y, c.x);
        float swirl = (sin(t * 3. + r * 5. - uTime * 2.6) * .5 + .5) * .65
          + (sin(t * 5. - r * 7. + uTime * 3.4) * .5 + .5) * .35;
        vec3 color = mix(dark * .55, bright, swirl * swirl)
          + vec3(1., .9, 1.) * pow(max(0., 1. - r * .75), 3.) * .7;
        float edge = 1. - smoothstep(.86, 1.02, body);
        float rim = smoothstep(.62, .98, body) * edge;
        float opening = smoothstep(1. - open * 1.4, 1.401 - open * 1.4, 1. - r * .4);
        gl_FragColor = vec4(color + bright * rim * .8, edge * (.78 + .2 * swirl) * opening);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new ThreeMesh(new PlaneGeometry(2.6, 4), material);
  mesh.position.y = 1.85;
  mesh.renderOrder = 3;
  return mesh;
}
