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
  Vector4,
} from 'three';
import { SIGHT, STEALTH } from '../../core/data';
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

/** The ring under a target. `part` shows how much work is left. */
export function dial() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      color: { value: new Color(palette.ring) },
      part: { value: 1 },
      show: { value: 0 },
    },
    vertexShader: FLAT,
    fragmentShader: `
      uniform vec3 color;
      uniform float part, show;
      varying vec2 vAt;
      void main() {
        float r = length(vAt), w = fwidth(r) * 1.2, a = atan(vAt.x, vAt.y) / 6.28318 + .5;
        float line = smoothstep(.84 - w, .84 + w, r) * (1. - smoothstep(1. - w, 1. + w, r));
        float inside = 1. - smoothstep(.8, .84, r);
        float ink = line * (a < part ? .95 : .28) + inside * .1;
        gl_FragColor = vec4(color, ink * show);
        #include <colorspace_fragment>
      }`,
  });
  return onGround(new Mesh(new PlaneGeometry(2.1, 2.1), material), 2);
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

/**
 * Red ground that fills up while a blow is on its way. With an `inner` part it is a ring, safe in the middle. With
 * `line` it is the way of an arrow, as long as the patch is high and as wide as it is wide.
 */
export function warningPatch() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      color: { value: new Color(palette.warning) },
      filled: { value: 0 },
      spread: { value: 1 },
      inner: { value: 0 },
      line: { value: 0 },
    },
    vertexShader: FLAT,
    fragmentShader: `
      uniform vec3 color;
      uniform float filled, spread, inner, line;
      varying vec2 vAt;
      void main() {
        if (line > 0.) {
          float side = abs(vAt.x), along = -vAt.y;
          float on = step(0., along) * (1. - smoothstep(.85, 1., along));
          float ink = .22 + .42 * step(along, filled) + .45 * smoothstep(.66, .8, side);
          gl_FragColor = vec4(color, on * ink);
          #include <colorspace_fragment>
          return;
        }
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

/** Side of the map under the pen editor, in squares. The map repeats, as the one of the building grid. */
export const PEN_MAP = 32;
/** How the map writes what a square is to the pen that the player changes. */
export const PEN_INK = { none: 0, pen: 85, free: 170, taken: 255 };

/** The ground of a pen while the player changes it: squares of it are golden, and those that can join have a plus. */
export function penGrid() {
  const map = new DataTexture(new Uint8Array(PEN_MAP ** 2), PEN_MAP, PEN_MAP, RedFormat, UnsignedByteType);
  map.wrapS = map.wrapT = RepeatWrapping;
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      pen: { value: new Color(palette.gold) },
      free: { value: new Color(palette.fits) },
      taken: { value: new Color(palette.blocked) },
      map: { value: map },
      time: { value: 0 },
      show: { value: 0 },
      /** Whether another square may join at all. */
      open: { value: 1 },
    },
    vertexShader: `
      varying vec2 vAt;
      void main() {
        vec4 p = modelMatrix * vec4(position, 1.);
        vAt = p.xz;
        gl_Position = projectionMatrix * viewMatrix * p;
      }`,
    fragmentShader: `
      uniform vec3 pen, free, taken;
      uniform sampler2D map;
      uniform float time, show, open;
      varying vec2 vAt;
      void main() {
        vec2 square = floor(vAt / 2.), off = vAt - square * 2. - 1.;
        float state = texture2D(map, (square + .5) / ${PEN_MAP.toFixed(1)}).r * 3.;
        if (state < .5) discard;
        float w = max(fwidth(vAt.x), fwidth(vAt.y));
        vec2 to = abs(off) - .66;
        float d = length(max(to, 0.)) + min(max(to.x, to.y), 0.) - .2;
        float inside = 1. - smoothstep(-w, w, d), edge = inside * smoothstep(-.11 - w, -.11, d);
        vec4 ink;
        if (state < 1.5) ink = vec4(pen, inside * .2 + edge * .35);
        else if (state < 2.5) {
          float breath = .5 + .5 * sin(time * 3.2);
          float dash = smoothstep(.34, .42, abs(fract((off.x + off.y) * 1.6) - .5) * 2.);
          // The camera looks from a corner, and a plus has to stand upright for it.
          vec2 arm = abs(vec2(off.x + off.y, off.x - off.y)) * .7071;
          float cross = 1. - smoothstep(.07, .07 + w, min(arm.x, arm.y));
          cross *= 1. - smoothstep(.3, .3 + w, max(arm.x, arm.y));
          ink = vec4(free, (inside * (.1 + .08 * breath) + edge * dash * .8 + cross * .95) * mix(.3, 1., open));
        } else ink = vec4(taken, inside * .16);
        gl_FragColor = vec4(ink.rgb, min(ink.a, 1.) * show);
        #include <colorspace_fragment>
      }`,
  });
  const size = PEN_MAP * 2;
  const mesh = onGround(new Mesh(new PlaneGeometry(size, size, PEN_MAP, PEN_MAP), material), 1);
  return Object.assign(mesh, { map });
}

/** Deer whose sight shows at once. */
export const EYES = 5;
const SENSES = { size: 76, cell: 2 };
const glsl = (n: number) => n.toFixed(4);

/**
 * What a hunter has to know, on the ground: how far their steps are heard, blown away by the wind, and how far every
 * deer sees. It shows the same numbers as `core/rules/stalk.ts`: whoever stands in the light of a deer is seen.
 */
export function senses() {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      noiseColor: { value: new Color(palette.hunt.noise) },
      calm: { value: new Color(palette.hunt.sight[0]) },
      wary: { value: new Color(palette.hunt.sight[1]) },
      sure: { value: new Color(palette.hunt.sight[2]) },
      hero: { value: new Vector2() },
      /** How far the steps are heard in calm air. */
      noise: { value: 0 },
      /** Where the wind blows to. */
      wind: { value: new Vector2(0, 1) },
      /** Of every deer its place, and the way it looks. */
      eyes: { value: Array.from({ length: EYES }, () => new Vector4()) },
      /** How far it sees, next to a hero in the open, and how sure it is that somebody is there. */
      minds: { value: Array.from({ length: EYES }, () => new Vector2()) },
      time: { value: 0 },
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
      uniform vec3 noiseColor, calm, wary, sure;
      uniform vec2 hero, wind, minds[${EYES}];
      uniform vec4 eyes[${EYES}];
      uniform float noise, time, show;
      varying vec2 vAt;
      vec4 over(vec4 top, vec4 under) {
        float a = top.a + under.a * (1. - top.a);
        return vec4((top.rgb * top.a + under.rgb * under.a * (1. - top.a)) / max(a, .001), a);
      }
      float edge(float r, float at, float wide, float w) {
        return smoothstep(at - wide - w, at - wide, r) * (1. - smoothstep(at - w, at, r));
      }
      void main() {
        float w = max(fwidth(vAt.x), fwidth(vAt.y)) * 1.3;
        vec4 ink = vec4(0.);
        vec2 off = vAt - hero;
        float r = length(off);
        if (noise > .1) {
          float along = dot(off / max(r, .001), wind);
          float reach = noise * (along > 0. ? mix(1., ${glsl(STEALTH.windFor)}, along) : mix(1., ${glsl(STEALTH.windAgainst)}, -along));
          float part = r / reach, inside = 1. - smoothstep(.99, 1., part);
          // Waves run out with every step, and get weaker on the way.
          float wave = smoothstep(.72, 1., sin((part * 2.6 - time * 1.5) * 6.2832)) * (1. - part) * .5;
          float a = inside * (.05 + .1 * part * part + wave) + edge(r, reach, .1, w) * .85;
          ink = vec4(noiseColor, min(a, 1.));
        }
        for (int i = 0; i < ${EYES}; i++) {
          float far = minds[i].x, mind = minds[i].y;
          if (far < .01) continue;
          vec2 to = vAt - eyes[i].xy;
          float d = length(to);
          float turned = acos(clamp(dot(to / max(d, .001), eyes[i].zw), -1., 1.)) / 1.5708;
          float soft = smoothstep(0., 1., turned < 1. ? turned : turned - 1.);
          float reach = far * (turned < 1.
            ? mix(${glsl(SIGHT.front)}, ${glsl(SIGHT.side)}, soft)
            : mix(${glsl(SIGHT.side)}, ${glsl(SIGHT.back)}, soft));
          float part = d / reach;
          vec3 color = mind < .5 ? mix(calm, wary, mind * 2.) : mix(wary, sure, mind * 2. - 1.);
          float inside = 1. - smoothstep(.985, 1., part);
          // Rays from the eyes, so that it reads as a look and not as a place.
          float rays = .5 + .5 * sin(atan(to.x, to.y) * 46.);
          float a = inside * (.19 + .18 * (1. - part) + .05 * rays * part + .2 * mind);
          // What it is sure of fills up from the deer on.
          a += inside * (1. - smoothstep(mind * 1.05 - .03, mind * 1.05, part)) * step(.02, mind) * .2;
          a += edge(d, reach, .13, w) * (.75 + .25 * mind);
          ink = over(vec4(color, min(a, 1.)), ink);
        }
        ink.a *= show * (1. - smoothstep(${glsl(SENSES.size / 2 - 6)}, ${glsl(SENSES.size / 2 - 1)}, r));
        if (ink.a < .004) discard;
        gl_FragColor = ink;
        #include <colorspace_fragment>
      }`,
  });
  const { size, cell } = SENSES;
  return onGround(new Mesh(new PlaneGeometry(size, size, size / cell, size / cell), material), 1);
}

/** Where sheep walk ahead: three arrows that run forward on the ground. `scare` turns them from calm to hurried. */
export function trailArrows() {
  const { calm, hurried } = palette.herding;
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      show: { value: 0 },
      time: { value: 0 },
      scare: { value: 0 },
      calm: { value: new Color(calm) },
      hurried: { value: new Color(hurried) },
    },
    vertexShader: FLAT,
    fragmentShader: `
      uniform float show, time, scare;
      uniform vec3 calm, hurried;
      varying vec2 vAt;
      void main() {
        // One arrow for every part of the way.
        float along = vAt.y + .5;
        float bend = along - (.5 - abs(vAt.x)) * .22;
        float k = fract(bend * 3. - time);
        float line = smoothstep(.1, .2, k) * (1. - smoothstep(.5, .6, k));
        float side = 1. - smoothstep(.3, .36, abs(vAt.x));
        float ends = smoothstep(.02, .3, along) * (1. - smoothstep(.72, .98, along));
        float a = line * side * ends * show * .8;
        if (a < .01) discard;
        gl_FragColor = vec4(mix(calm, hurried, scare), a);
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(new PlaneGeometry(1, 1, 1, 8), material);
  mesh.geometry.rotateZ(Math.PI);
  return onGround(mesh, 2);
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
