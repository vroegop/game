import {
  CircleGeometry,
  Color,
  ExtrudeGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  Shape,
  ShaderMaterial,
  Vector2,
} from 'three';
import { palette } from '../palette';

const FLAT = `
  varying vec2 vAt;
  void main() {
    vAt = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

function onGround<M extends Mesh>(mesh: M, order: number): M {
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = order;
  return mesh;
}

/** A round spot on the ground. */
export function disc(color: string, opacity: number, radius: number) {
  const material = new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  return onGround(new Mesh(new CircleGeometry(radius, 40), material), 2);
}

/** The ring under a target. `part` shows how much work is left. */
export function dial() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { color: { value: new Color(palette.ring) }, part: { value: 1 }, show: { value: 0 } },
    vertexShader: FLAT,
    fragmentShader: `
      uniform vec3 color;
      uniform float part, show;
      varying vec2 vAt;
      void main() {
        float r = length(vAt), w = fwidth(r) * 1.2, a = atan(vAt.x, vAt.y) / 6.28318 + .5;
        float line = smoothstep(.84 - w, .84 + w, r) * (1. - smoothstep(1. - w, 1. + w, r));
        float inside = 1. - smoothstep(.8, .84, r);
        gl_FragColor = vec4(color, (line * (a < part ? .95 : .28) + inside * .1) * show);
        #include <colorspace_fragment>
      }`,
  });
  return onGround(new Mesh(new PlaneGeometry(2.2, 2.2), material), 2);
}

/** The ground that a helper gathers on: a soft field with a dashed edge. */
export function reachField(radius: number) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { color: { value: new Color(palette.fits) }, show: { value: 0 }, turn: { value: 0 } },
    vertexShader: FLAT,
    fragmentShader: `
      uniform vec3 color;
      uniform float show, turn;
      varying vec2 vAt;
      void main() {
        float r = length(vAt), edge = ${radius.toFixed(2)};
        float line = smoothstep(edge - .22, edge - .16, r) * (1. - smoothstep(edge - .04, edge, r));
        float dash = smoothstep(.3, .36, abs(fract(atan(vAt.x, vAt.y) / 6.28318 * 44. + turn) - .5) * 2.);
        float field = 1. - smoothstep(edge - .1, edge, r);
        gl_FragColor = vec4(color, (line * dash * .95 + field * .13) * show);
        #include <colorspace_fragment>
      }`,
  });
  return onGround(new Mesh(new PlaneGeometry(radius * 2, radius * 2), material), 1);
}

/** Red ground that fills up while a blow is on its way. */
export function warningPatch() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { color: { value: new Color(palette.warning) }, filled: { value: 0 }, spread: { value: 1 } },
    vertexShader: FLAT,
    fragmentShader: `
      uniform vec3 color;
      uniform float filled, spread;
      varying vec2 vAt;
      void main() {
        float r = length(vAt), a = abs(atan(vAt.x, -vAt.y));
        float inside = (1. - smoothstep(.97, 1., r)) * (1. - smoothstep(spread - .04, spread, a));
        float rim = smoothstep(.9, .95, r);
        float full = 1. - smoothstep(filled - .02, filled, r);
        gl_FragColor = vec4(color, inside * (.22 + .42 * full + .5 * rim));
        #include <colorspace_fragment>
      }`,
  });
  return onGround(new Mesh(new PlaneGeometry(2, 2), material), 2);
}

/** The building grid. It only shows close to the piece. */
export function buildingGrid() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      color: { value: new Color(palette.ring) },
      middle: { value: new Vector2() },
      show: { value: 0 },
    },
    vertexShader: `
      varying vec2 vAt;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        vAt = p.xz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform vec2 middle;
      uniform float show;
      varying vec2 vAt;
      void main() {
        vec2 g = abs(fract(vAt / 2. + .5) - .5) * 2., w = fwidth(vAt) * 1.1;
        float line = max(1. - smoothstep(w.x * .5, w.x * 1.5, g.x), 1. - smoothstep(w.y * .5, w.y * 1.5, g.y));
        gl_FragColor = vec4(color, line * .5 * show * (1. - smoothstep(3., 9.5, distance(vAt, middle))));
        #include <colorspace_fragment>
      }`,
  });
  return onGround(new Mesh(new PlaneGeometry(22, 22), material), 1);
}

/** The arrow that floats above the next goal. */
export function pointer() {
  const shape = new Shape();
  shape.moveTo(0, -0.62);
  for (const [x, y] of [
    [0.58, 0.18],
    [0.24, 0.18],
    [0.24, 0.62],
    [-0.24, 0.62],
    [-0.24, 0.18],
    [-0.58, 0.18],
  ] as const)
    shape.lineTo(x, y);
  const geometry = new ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelSize: 0.07,
    bevelThickness: 0.07,
    bevelSegments: 2,
  });
  geometry.center();
  const material = new MeshLambertMaterial({
    color: palette.marker,
    emissive: palette.markerGlow,
    emissiveIntensity: 0.55,
  });
  return new Mesh(geometry, material);
}
