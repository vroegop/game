import {
  CircleGeometry,
  Color,
  DataTexture,
  ExtrudeGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PlaneGeometry,
  RedFormat,
  RepeatWrapping,
  RingGeometry,
  Shape,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector3,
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

/** Runs around the ground of a camp, to see from above. The world gives it its size. */
export function campEdge() {
  const material = new MeshBasicMaterial({ color: palette.gold, transparent: true, depthWrite: false });
  return onGround(new Mesh(new RingGeometry(0.985, 1, 96), material), 1);
}

/**
 * The ring under a target. `part` shows how much work is left, and a mark around it stands for every load in a vein:
 * `loads` of `whole` are bright.
 */
export function dial() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      color: { value: new Color(palette.ring) },
      rich: { value: new Color(palette.gold) },
      edge: { value: new Color(palette.dark) },
      part: { value: 1 },
      show: { value: 0 },
      loads: { value: 0 },
      whole: { value: 0 },
    },
    vertexShader: FLAT,
    fragmentShader: `
      uniform vec3 color, rich, edge;
      uniform float part, show, loads, whole;
      varying vec2 vAt;
      void main() {
        float r = length(vAt), w = fwidth(r) * 1.2, a = atan(vAt.x, vAt.y) / 6.28318 + .5;
        float line = smoothstep(.84 - w, .84 + w, r) * (1. - smoothstep(1. - w, 1. + w, r));
        float inside = 1. - smoothstep(.8, .84, r);
        float ink = line * (a < part ? .95 : .28) + inside * .1;
        float mark = 0., rim = 0., full = 0.;
        if (whole > 1.) {
          float n = a * whole, off = (fract(n) - .5) * 6.28318 / whole * r;
          float d = length(vec2(off, r - 1.17));
          mark = 1. - smoothstep(.085 - w, .085 + w, d);
          rim = 1. - smoothstep(.12 - w, .12 + w, d);
          full = step(floor(n) + .5, loads);
        }
        vec3 spot = mix(edge, rich, mark * full);
        gl_FragColor = vec4(mix(color, spot, rim), max(ink, rim * mix(.35, .95, full)) * show);
        #include <colorspace_fragment>
      }`,
  });
  return onGround(new Mesh(new PlaneGeometry(2.6, 2.6), material), 2);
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
  return onGround(new Mesh(new PlaneGeometry(radius * 2, radius * 2, radius, radius), material), 1);
}

/** Red ground that fills up while a blow is on its way. With an `inner` part it is a ring, safe in the middle. */
export function warningPatch() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      color: { value: new Color(palette.warning) },
      filled: { value: 0 },
      spread: { value: 1 },
      inner: { value: 0 },
    },
    vertexShader: FLAT,
    fragmentShader: `
      uniform vec3 color;
      uniform float filled, spread, inner;
      varying vec2 vAt;
      void main() {
        float r = length(vAt), a = abs(atan(vAt.x, -vAt.y));
        float inside = (1. - smoothstep(.97, 1., r)) * (1. - smoothstep(spread - .04, spread, a));
        inside *= inner > 0. ? smoothstep(inner - .02, inner + .01, r) : 1.;
        float rim = smoothstep(.9, .95, r) + (inner > 0. ? 1. - smoothstep(inner + .02, inner + .05, r) : 0.);
        float front = mix(inner, 1., filled);
        float full = 1. - smoothstep(front - .02, front, r);
        gl_FragColor = vec4(color, inside * (.22 + .42 * full + .5 * min(rim, 1.)));
        #include <colorspace_fragment>
      }`,
  });
  return onGround(new Mesh(new PlaneGeometry(2, 2), material), 2);
}

/** Side of the map under the building grid, in steps of one pace. The map repeats, so it never has to move. */
export const FOOTING_SIZE = 64;
/** How the map writes what the ground is like. */
export const FOOTING_INK = { free: 0, taken: 0, blocked: 128, outside: 255 };

/**
 * The building grid. Its lines only show close to the piece. Red ground is taken by something, dark ground
 * lies outside the camp, and a golden line runs around the camp.
 */
export function buildingGrid() {
  const footing = new DataTexture(
    new Uint8Array(FOOTING_SIZE ** 2),
    FOOTING_SIZE,
    FOOTING_SIZE,
    RedFormat,
    UnsignedByteType,
  );
  footing.wrapS = footing.wrapT = RepeatWrapping;
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      color: { value: new Color(palette.ring) },
      blocked: { value: new Color(palette.blockedGlow) },
      outside: { value: new Color(palette.outside) },
      edge: { value: new Color(palette.gold) },
      middle: { value: new Vector2() },
      /** The campfire, and how far its ground goes. */
      camp: { value: new Vector3() },
      footing: { value: footing },
      /** 0 for squares, 1 for the sides of squares, 2 for any place. */
      kind: { value: 0 },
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
      uniform vec3 color, blocked, outside, edge, camp;
      uniform vec2 middle;
      uniform float show, kind;
      uniform sampler2D footing;
      varying vec2 vAt;
      float ink(vec2 p) { return texture2D(footing, (p + .5) / ${FOOTING_SIZE.toFixed(1)}).r; }
      vec4 over(vec4 top, vec4 under) {
        float a = top.a + under.a * (1. - top.a);
        return vec4((top.rgb * top.a + under.rgb * under.a * (1. - top.a)) / max(a, .001), a);
      }
      void main() {
        vec2 square = floor(vAt / 2.) * 2. + 1., off = vAt - square, spot = square;
        float mark = 1. - smoothstep(.86, .92, max(abs(off.x), abs(off.y)));
        if (kind > 1.5) {
          spot = floor(vAt + .5);
          mark = 1.;
        } else if (kind > .5) {
          bool side = abs(off.x) > abs(off.y);
          spot += side ? vec2(sign(off.x), 0.) : vec2(0., sign(off.y));
          mark = smoothstep(.7, .76, max(abs(off.x), abs(off.y)));
        }
        float state = ink(spot), away = distance(vAt, middle);
        float isOut = step(.75, state), isBlocked = step(.25, state) * (1. - isOut);

        vec2 g = abs(fract(vAt / 2. + .5) - .5) * 2., w = fwidth(vAt) * 1.1;
        float line = max(1. - smoothstep(w.x * .5, w.x * 1.5, g.x), 1. - smoothstep(w.y * .5, w.y * 1.5, g.y));
        vec4 ground = vec4(outside, isOut * .5);
        ground = over(vec4(color, line * .5 * (1. - smoothstep(3., 9.5, away))), ground);
        ground = over(vec4(blocked, isBlocked * mark * .5), ground);
        float rim = abs(distance(vAt, camp.xy) - camp.z), soft = fwidth(rim);
        ground = over(vec4(edge, (1. - smoothstep(.09, .09 + soft, rim)) * .9), ground);
        gl_FragColor = vec4(ground.rgb, ground.a * show * (1. - smoothstep(24., 30., away)));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = onGround(
    new Mesh(new PlaneGeometry(FOOTING_SIZE, FOOTING_SIZE, FOOTING_SIZE / 2, FOOTING_SIZE / 2), material),
    1,
  );
  return Object.assign(mesh, { footing });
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
