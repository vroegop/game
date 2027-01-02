import { AdditiveBlending, Color, DoubleSide, ShaderMaterial } from 'three';
import { shaderTime } from '../engine/frame';

/** Light that falls from above, without edges: it fades to its sides, and towards the floor. */
export function lightFall(color: string, power = 0.15): ShaderMaterial {
  return new ShaderMaterial({
    ...{ transparent: true, depthWrite: false, side: DoubleSide, blending: AdditiveBlending },
    uniforms: { uTime: shaderTime, color: { value: new Color(color) }, power: { value: power } },
    vertexShader: `
      varying float vFace, vHigh;
      void main() {
        vec4 at = modelViewMatrix * vec4(position, 1.);
        vFace = abs(dot(normalize(normalMatrix * normal), normalize(at.xyz)));
        vHigh = position.y;
        gl_Position = projectionMatrix * at;
      }`,
    fragmentShader: `
      uniform vec3 color;
      uniform float uTime, power;
      varying float vFace, vHigh;
      void main() {
        float soft = vFace * vFace * smoothstep(0., 5., vHigh) * (1. - smoothstep(12., 19., vHigh) * .5);
        gl_FragColor = vec4(color, soft * power * (1. + .1 * sin(uTime * .8)));
        #include <colorspace_fragment>
      }`,
  });
}
