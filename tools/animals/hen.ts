/** A hen of our own, with bones and moves. Everything is in the measures of the game: one is a pace. */
import { Document } from '@gltf-transform/core';
import { Euler, Matrix4, Quaternion } from 'three';
import type { Animal, Point, Round } from './animals.ts';

const both = (round: Round): Round[] =>
  [1, -1].map((way) => ({
    ...round,
    bone: round.bone.replace('*', way > 0 ? 'L' : 'R'),
    at: [round.at[0] * way, round.at[1], round.at[2]],
    ...(round.turn && { turn: [round.turn[0], round.turn[1] * way, round.turn[2] * way] as const }),
  }));

type Bone = 'Body' | 'Neck' | 'Head' | 'Tail' | 'WingL' | 'WingR' | 'LegL' | 'LegR';
/** Where each bone turns, and what it hangs on. */
const BONES: Record<Bone, { on?: Bone; at: Point }> = {
  Body: { at: [0, 0.34, 0] },
  Neck: { on: 'Body', at: [0, 0.5, 0.17] },
  Head: { on: 'Neck', at: [0, 0.72, 0.24] },
  Tail: { on: 'Body', at: [0, 0.46, -0.2] },
  WingL: { on: 'Body', at: [0.17, 0.48, 0.08] },
  WingR: { on: 'Body', at: [-0.17, 0.48, 0.08] },
  LegL: { at: [0.095, 0.27, 0.01] },
  LegR: { at: [-0.095, 0.27, 0.01] },
};

type Pose = Partial<Record<Bone, Point>> & { up?: number };
const { sin, cos, max, PI } = Math;
/** Every move is a pose for a moment from 0 to 1, and how long it takes in seconds. */
const MOVES: Record<string, { seconds: number; steps: number; pose: (k: number) => Pose }> = {
  idle: {
    seconds: 2.6,
    steps: 12,
    pose: (k) => {
      const breath = sin(k * PI * 2);
      return {
        up: breath * 0.004,
        Neck: [breath * 0.04, 0, 0],
        Head: [-breath * 0.04, 0, 0],
        Tail: [breath * 0.05, 0, 0],
      };
    },
  },
  /** Hens turn their head with a jerk, and look with one eye. */
  look: {
    seconds: 3.2,
    steps: 32,
    pose: (k) => {
      const jerk =
        k < 0.06
          ? k / 0.06
          : k < 0.36
            ? 1
            : k < 0.42
              ? 1 - ((k - 0.36) / 0.06) * 2
              : k < 0.84
                ? -1
                : k < 0.9
                  ? -1 + (k - 0.84) / 0.06
                  : 0;
      return {
        Neck: [-0.06, jerk * 0.35, 0],
        Head: [0, jerk * 0.45, jerk * 0.22],
        Tail: [0, jerk * 0.12, 0],
      };
    },
  },
  /** Three pecks, and a look around. */
  graze: {
    seconds: 2.4,
    steps: 36,
    pose: (k) => {
      const low = k < 0.1 ? k / 0.1 : k < 0.66 ? 1 : max(0, 1 - (k - 0.66) / 0.1);
      const peck = k > 0.1 && k < 0.66 ? max(0, sin(((k - 0.1) / 0.56) * PI * 6)) : 0;
      return {
        Body: [low * 0.5 + peck * 0.16, 0, 0],
        Neck: [low * 0.85 + peck * 0.25, 0, 0],
        Head: [low * 0.15 - peck * 0.1, 0, 0],
        Tail: [-low * 0.2, 0, 0],
      };
    },
  },
  /** The head stays behind with every step and jumps forward again. */
  walk: {
    seconds: 0.62,
    steps: 16,
    pose: (k) => {
      const a = k * PI * 2;
      const nod = sin(a * 2);
      return {
        up: (1 - cos(a * 2)) * 0.008,
        Body: [0.04, 0, sin(a) * 0.07],
        Neck: [0.1 + nod * 0.2, 0, 0],
        Head: [-0.1 - nod * 0.2, 0, -sin(a) * 0.07],
        Tail: [nod * 0.08, 0, 0],
        LegL: [sin(a) * 0.62, 0, 0],
        LegR: [-sin(a) * 0.62, 0, 0],
      };
    },
  },
  run: {
    seconds: 0.34,
    steps: 12,
    pose: (k) => {
      const a = k * PI * 2;
      const flap = 0.75 + sin(a * 2) * 0.45;
      return {
        up: (1 - cos(a * 2)) * 0.022,
        Body: [0.2, 0, sin(a) * 0.1],
        Neck: [0.25, 0, 0],
        Head: [-0.35, 0, 0],
        WingL: [0, 0, flap],
        WingR: [0, 0, -flap],
        LegL: [sin(a) * 0.95, 0, 0],
        LegR: [-sin(a) * 0.95, 0, 0],
      };
    },
  },
};

/** Her bones and moves. `build.ts` puts the shape on them. */
export function hatch(): Document {
  const doc = new Document();
  const buffer = doc.createBuffer();
  const scene = doc.createScene();
  const armature = doc.createNode('Armature');
  scene.addChild(armature);
  const skin = doc.createSkin('hen');
  const inverses: number[] = [];
  const nodes = new Map<string, ReturnType<typeof doc.createNode>>();
  const rest = (name: Bone): Point => {
    const { on, at } = BONES[name];
    const from = on ? BONES[on].at : [0, 0, 0];
    return [at[0] - from[0]!, at[1] - from[1]!, at[2] - from[2]!];
  };
  for (const [name, { on, at }] of Object.entries(BONES) as [Bone, (typeof BONES)[Bone]][]) {
    const node = doc.createNode(name).setTranslation([...rest(name)]);
    (on ? nodes.get(on)! : armature).addChild(node);
    nodes.set(name, node);
    skin.addJoint(node);
    inverses.push(...new Matrix4().makeTranslation(-at[0], -at[1], -at[2]).elements);
  }
  const numbers = (type: 'SCALAR' | 'VEC3' | 'VEC4' | 'MAT4', list: number[]) =>
    doc.createAccessor().setType(type).setArray(new Float32Array(list)).setBuffer(buffer);
  skin.setInverseBindMatrices(numbers('MAT4', inverses));
  for (const [id, { seconds, steps, pose }] of Object.entries(MOVES)) {
    const clip = doc.createAnimation(id);
    const times = Array.from({ length: steps + 1 }, (_, i) => (i / steps) * seconds);
    const poses = times.map((_, i) => pose(i === steps ? 0 : i / steps));
    const input = numbers('SCALAR', times);
    const add = (bone: string, path: 'rotation' | 'translation', list: number[]) => {
      const sampler = doc
        .createAnimationSampler()
        .setInput(input)
        .setOutput(numbers(path === 'rotation' ? 'VEC4' : 'VEC3', list));
      clip
        .addSampler(sampler)
        .addChannel(
          doc
            .createAnimationChannel()
            .setTargetNode(nodes.get(bone)!)
            .setTargetPath(path)
            .setSampler(sampler),
        );
    };
    // Every clip moves every bone, or the last one would leave its pose behind.
    for (const bone of Object.keys(BONES) as Bone[])
      add(
        bone,
        'rotation',
        poses.flatMap((p) => new Quaternion().setFromEuler(new Euler(...(p[bone] ?? [0, 0, 0]))).toArray()),
      );
    const [x, y, z] = rest('Body');
    add(
      'Body',
      'translation',
      poses.flatMap(({ up = 0 }) => [x, y + up, z]),
    );
  }
  const body = doc
    .createNode('hen-body')
    .setSkin(skin)
    .setMesh(doc.createMesh('hen').addPrimitive(doc.createPrimitive()));
  armature.addChild(body);
  return doc;
}

export const HEN: Animal = {
  file: '',
  size: 1,
  bare: true,
  detail: 0.5,
  regions: {},
  extra: [
    { region: 'coat', bone: 'Body', at: [0, 0.39, -0.02], reach: [0.22, 0.2, 0.27], turn: [-0.12, 0, 0] },
    { region: 'light', bone: 'Body', at: [0, 0.37, 0.12], reach: [0.18, 0.18, 0.17] },
    {
      region: 'coat',
      bone: 'Neck',
      at: [0, 0.57, 0.19],
      reach: [0.125, 0.19, 0.125],
      turn: [0.3, 0, 0],
      taper: 0.25,
    },
    { region: 'coat', bone: 'Head', at: [0, 0.745, 0.25], reach: [0.115, 0.115, 0.12] },
    {
      region: 'nose',
      bone: 'Head',
      at: [0, 0.725, 0.385],
      reach: [0.04, 0.085, 0.045],
      turn: [1.65, 0, 0],
      taper: 0.75,
      detail: 1,
    },
    { region: 'horn', bone: 'Head', at: [0, 0.865, 0.3], reach: [0.025, 0.05, 0.045], detail: 1 },
    { region: 'horn', bone: 'Head', at: [0, 0.885, 0.235], reach: [0.027, 0.062, 0.05], detail: 1 },
    { region: 'horn', bone: 'Head', at: [0, 0.86, 0.165], reach: [0.025, 0.05, 0.045], detail: 1 },
    { region: 'horn', bone: 'Head', at: [0, 0.67, 0.345], reach: [0.032, 0.055, 0.03], detail: 1 },
    ...both({ region: 'eye', bone: 'Head', at: [0.096, 0.765, 0.3], reach: [0.02, 0.029, 0.026], detail: 1 }),
    ...both({
      region: 'patch',
      bone: 'Wing*',
      at: [0.2, 0.41, -0.04],
      reach: [0.055, 0.125, 0.19],
      turn: [-0.2, 0.1, 0.12],
    }),
    // A fan of three feathers.
    {
      region: 'patch',
      bone: 'Tail',
      at: [0, 0.6, -0.31],
      reach: [0.055, 0.2, 0.09],
      turn: [-0.5, 0, 0],
      detail: 1,
    },
    ...both({
      region: 'patch',
      bone: 'Tail',
      at: [0.055, 0.56, -0.31],
      reach: [0.05, 0.17, 0.08],
      turn: [-0.7, 0, -0.28],
      detail: 1,
    }),
    { region: 'coat', bone: 'Tail', at: [0, 0.45, -0.22], reach: [0.13, 0.14, 0.14] },
    ...both({
      region: 'nose',
      bone: 'Leg*',
      at: [0.095, 0.14, 0.01],
      reach: [0.024, 0.15, 0.024],
      detail: 1,
    }),
    ...both({
      region: 'nose',
      bone: 'Leg*',
      at: [0.095, 0.02, 0.05],
      reach: [0.055, 0.02, 0.085],
      detail: 1,
    }),
  ],
  clips: { idle: 'idle', look: 'look', graze: 'graze', walk: 'walk', run: 'run' },
};
