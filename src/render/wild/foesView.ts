import { type Object3D, SkinnedMesh } from 'three';
import type { CharacterId } from '../../assets/generated';
import type { CaptainId, FoeKind } from '../../core/data';
import type { Vec2 } from '../../core/math';
import type { Foe, Warning } from '../../core/wild/foe';
import { pops } from '../../app/pops';
import { warningPatch } from '../craft/marks';
import { tool, type ToolId } from '../craft/tools';
import { Figure } from '../engine/figure';
import { frame, now, random } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

interface Look {
  character: CharacterId;
  weapon: ToolId;
  other?: ToolId;
  shield?: boolean;
  /** How tall the model is by itself, where a skeleton is 1. */
  scale?: number;
  /** Height of its chest and of its head, at the size it has in the first captain wave. */
  chest: number;
  head: number;
}
const LOOKS: Record<Exclude<FoeKind, 'boss'> | CaptainId, Look> = {
  minion: { character: 'skeletonMinion', weapon: 'sabre', chest: 1.4, head: 2.2 },
  warrior: { character: 'skeletonWarrior', weapon: 'sword', shield: true, chest: 1.4, head: 2.2 },
  grumm: { character: 'skeletonGolem', weapon: 'maul', scale: 0.62, chest: 2.6, head: 4.4 },
  skitter: { character: 'skeletonRogue', weapon: 'dagger', other: 'dagger', chest: 2, head: 3.6 },
  whisper: { character: 'skeletonMage', weapon: 'staff', chest: 2, head: 4 },
};
const lookOf = (foe: Foe): Look => LOOKS[foe.captain?.id ?? (foe.kind as 'minion' | 'warrior')];
/** Where a strike hits it, for the rings and the numbers. */
export const chestOf = (foe: Foe): number => lookOf(foe).chest + foe.body.lift;

/** The fallen sink into the ground in their last moments. */
const SINKING = { seconds: 0.4, speed: 1.6 };
/** A large one lies on the ground for as long, so it has to sink faster. */
const HEAVY = 2.4;

export class FoesView implements View {
  private readonly stage: Stage;
  private readonly shown = new Map<Foe, Figure>();
  /** One for every blow that is on its way. They are used again. */
  private readonly patches: ReturnType<typeof warningPatch>[] = [];

  constructor(stage: Stage) {
    this.stage = stage;
    const { sparks, chips } = stage;
    stage.on('foeRises', ({ foe }) => {
      const { x, z } = foe.body.position;
      const large = foe.isBoss ? 2 : 1;
      stage.dust({ x, y: 0.2, z }, 12 * large, 0.4);
      chips.burst({ x, y: 0.3, z }, palette.earth, 14 * large, { up: 6 });
      const soul = foe.captain ? [palette.captains[foe.captain.id].glow] : palette.soul;
      sparks.burst({ x, y: 0.4, z }, soul, 10 * large, { speed: 2 * large, up: 4 });
      if (foe.isBoss) stage.shake(0.3);
    });
    stage.on('struck', ({ foe, damage, perfect }) => {
      const { x, z } = foe.body.position;
      const y = chestOf(foe);
      stage.shake(perfect ? 0.18 : 0.08);
      chips.burst({ x, y: y - 0.2, z }, palette.bones, perfect ? 16 : 9, { speed: 5 });
      const colors = perfect ? [palette.gold, palette.goldLight] : palette.white;
      sparks.burst({ x, y, z }, colors, perfect ? 12 : 5, { speed: 5 });
      const at = stage.toScreen(x + random(-0.3, 0.3), y + 0.9, z);
      const text = String(Math.round(damage * 10));
      if (at) pops.emit('float', { ...at, text, tone: perfect ? 'perfect' : 'damage' });
    });
    stage.on('foeFalls', ({ foe }) => {
      const { x, z } = foe.body.position;
      if (foe.called) sparks.burst({ x, y: 1, z }, [palette.captains.whisper.glow], 14, { speed: 2, up: 5 });
      if (!foe.isBoss) return;
      stage.shake(0.5);
      sparks.burst({ x, y: 2, z }, palette.bossFalls, 50, { speed: 9, up: 8, life: 1.2 });
    });
    stage.on('foeStrikes', ({ foe, blow }) => this.strikes(foe, blow));
    stage.on('foeLeaps', ({ foe }) => {
      const { x, z } = foe.body.position;
      stage.dust({ x, y: 0.2, z }, 14, 0.35);
    });
    stage.on('foeBlinks', ({ foe, from }) => {
      this.puff(from);
      this.puff(foe.body.position);
      stage.shake(0.12);
    });
  }

  update(): void {
    const foes = this.stage.game.trip?.foes ?? [];
    for (const [foe, figure] of this.shown) {
      if (foes.includes(foe)) continue;
      this.stage.root.remove(figure.object);
      this.shown.delete(foe);
    }
    let used = 0;
    for (const foe of foes) {
      const figure = this.shown.get(foe) ?? this.show(foe);
      figure.update();
      if (foe.dead && foe.remains < SINKING.seconds) {
        const speed = SINKING.speed * (foe.isBoss ? HEAVY : 1);
        figure.object.position.y = (foe.remains - SINKING.seconds) * speed;
      }
      for (const warning of foe.warnings) this.mark(used++, warning);
      if (foe.captain && !foe.dead) this.glow(foe, figure);
    }
    for (; used < this.patches.length; used++) this.patches[used]!.visible = false;
  }
  dispose(): void {
    for (const { geometry, material } of this.patches) {
      geometry.dispose();
      material.dispose();
    }
  }

  private mark(i: number, { x, z, heading, radius, inner, filled, spread }: Warning): void {
    let patch = this.patches[i];
    if (!patch) {
      patch = warningPatch();
      this.patches.push(patch);
      this.stage.root.add(patch);
    }
    patch.visible = true;
    patch.position.set(x, 0.06, z);
    patch.rotation.z = heading;
    patch.scale.setScalar(radius);
    const { uniforms } = patch.material;
    uniforms.filled!.value = Math.min(1, filled);
    uniforms.inner!.value = inner / radius;
    // Past half a turn the shape is a full circle.
    uniforms.spread!.value = spread >= Math.PI ? 9 : spread;
  }

  /** What a captain leaves in the air: stars when it is dizzy, and a trail in its own color when it is not. */
  private glow(foe: Foe, { object }: Figure): void {
    const { x, y, z } = object.position;
    const { sparks } = this.stage;
    const { id, dizzy, leaping } = foe.captain!;
    const head = y + lookOf(foe).head;
    if (dizzy) {
      if (!now(26)) return;
      const angle = frame.time * 7 + (Math.random() < 0.5 ? Math.PI : 0);
      const at = { x: x + Math.cos(angle) * 0.9, y: head, z: z + Math.sin(angle) * 0.9 };
      sparks.add(at, palette.gold, { velocity: [0, 0.2, 0], size: 0.2, life: 0.4 });
      return;
    }
    if (!foe.ready || !now(leaping ? 60 : id === 'whisper' ? 9 : 4)) return;
    const at = { x: x + random(-0.5, 0.5), y: y + random(0.4, head * 0.8), z: z + random(-0.5, 0.5) };
    const up = leaping ? 0 : random(0.5, 1.2);
    sparks.add(at, palette.captains[id].glow, { velocity: [0, up, 0], size: 0.13, life: 0.7 });
  }

  private strikes(foe: Foe, { x, z, inner, radius }: Warning): void {
    const id = foe.captain?.id;
    if (!id) return;
    const { stage } = this;
    const at = { x, y: 0.2, z };
    if (id === 'whisper') {
      stage.shake(0.12);
      stage.sparks.burst(at, [palette.captains.whisper.glow, palette.parts.glassTip], 22, {
        speed: 3,
        up: 8,
      });
      return;
    }
    stage.shake(id === 'grumm' ? 0.42 : 0.25);
    if (!inner) {
      stage.dust(at, id === 'grumm' ? 26 : 16, 0.42);
      stage.chips.burst(at, palette.earth, id === 'grumm' ? 18 : 8, { speed: 5, up: 6 });
      return;
    }
    // The ring breaks the ground all around.
    const middle = (inner + radius) / 2;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const spot = { x: x + Math.cos(a) * middle, y: 0.2, z: z + Math.sin(a) * middle };
      stage.chips.burst(spot, palette.earth, 3, { speed: 2, up: 6 });
      stage.dust(spot, 2, 0.4);
    }
  }
  private puff({ x, z }: Vec2): void {
    const { glow } = palette.captains.whisper;
    this.stage.sparks.burst({ x, y: 1.4, z }, [glow, palette.parts.glassTip], 26, { speed: 3, up: 3 });
    this.stage.dust({ x, y: 0.6, z }, 8, 0.4);
  }

  private show(foe: Foe): Figure {
    const { models, root } = this.stage;
    const { character, weapon, other, shield, scale = 1 } = lookOf(foe);
    const figure = new Figure(models, foe.body, character);
    figure.object.scale.setScalar(foe.size * scale);
    figure.hold('right', tool(models, weapon, 3));
    const left: Object3D | null = shield ? models.make('shieldRound', 0.8, false) : null;
    figure.hold('left', other ? tool(models, other, 3) : left);
    // With nine foes, a shadow for every weapon and helmet would nearly double the draw calls.
    figure.object.traverse((node) => (node.castShadow &&= node instanceof SkinnedMesh));
    root.add(figure.object);
    this.shown.set(foe, figure);
    return figure;
  }
}
