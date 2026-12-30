import {
  Color,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
} from 'three';
import { palette } from '../palette';

const PIECES = 40;

/**
 * Lines of wind that draw themselves through the air: each has a head that runs ahead, a body that follows its
 * path and a tail that catches up. Some make one curl on the way. All of them are one draw call.
 *
 * Every line has two attributes that change when it starts again:
 * `aFrom` is where it starts and the way it blows, `aLine` is its age (0 to 1), length, seed and curl.
 */
export function windLines(count: number) {
  const strip = new PlaneGeometry(1, 1, PIECES, 1);
  const shape = new InstancedBufferGeometry();
  shape.index = strip.index;
  shape.setAttribute('position', strip.getAttribute('position'));
  const from = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  const line = new InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(DynamicDrawUsage);
  shape.setAttribute('aFrom', from);
  shape.setAttribute('aLine', line);
  shape.instanceCount = count;
  const power = { value: 0 };
  const width = { value: 1 };
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { power, width, color: { value: new Color(palette.wind) } },
    vertexShader: `
      attribute vec4 aFrom, aLine;
      uniform float width;
      varying float vAlong, vAcross, vAge;
      // A place on the path: d paces from its start.
      vec3 path(float d) {
        float seed = aLine.z, r = aLine.w, middle = aLine.y * .62;
        float turn = smoothstep(0., 1., clamp((d - middle) / (3.6 * max(r, .01)) + .5, 0., 1.)) * 6.2832;
        float ahead = d + sin(turn) * r;
        float side = sin(d * .42 + seed) * .5 + sin(d * .17 + seed * 2.) * .8;
        float up = (1. - cos(turn)) * r + sin(d * .27 + seed * 3.) * .22;
        vec2 to = vec2(sin(aFrom.w), cos(aFrom.w));
        return vec3(aFrom.x + to.x * ahead + to.y * side, aFrom.y + up, aFrom.z + to.y * ahead - to.x * side);
      }
      void main() {
        float k = position.x + .5, age = aLine.x, reach = aLine.y;
        // The head slows down at the end, and the tail starts later and catches up.
        float head = 1. - pow(1. - min(1., age * 1.25), 2.2);
        float tail = pow(clamp((age - .22) / .78, 0., 1.), 1.7);
        float d = reach * mix(tail, head, k);
        vec3 at = path(d), next = path(d + .06);
        vec4 a = viewMatrix * vec4(at, 1.), b = viewMatrix * vec4(next, 1.);
        vec2 along = normalize(b.xy - a.xy + vec2(1e-5));
        // Thin at both ends, thickest behind the head.
        float thick = width * sin(3.1416 * pow(k, 1.5)) * (.6 + .4 * fract(aLine.z * 1.7));
        a.xy += vec2(-along.y, along.x) * position.y * thick;
        vAlong = k;
        vAcross = position.y * 2.;
        vAge = age;
        gl_Position = projectionMatrix * a;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float power;
      varying float vAlong, vAcross, vAge;
      void main() {
        float soft = 1. - smoothstep(.35, 1., abs(vAcross));
        float fade = smoothstep(0., .12, vAge) * (1. - smoothstep(.72, 1., vAge));
        gl_FragColor = vec4(color, power * soft * fade * smoothstep(0., .5, vAlong));
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new Mesh(shape, material);
  mesh.frustumCulled = false;
  return { mesh, from, line, power, width };
}
