import { Color, Matrix4, Object3D, Vector3 } from 'three';
import type { CharacterId } from '../../assets/generated';
import { SPELL_IDS, type CaptainId, type RankId, type SpellId } from '../../core/data';
import { lerp, type Vec2 } from '../../core/math';
import type { Foe, Warning } from '../../core/dungeon/foe';
import type { Arrow } from '../../core/dungeon/dungeon';
import { pops } from '../../app/pops';
import { warningPatch } from '../craft/marks';
import { spellParts } from '../craft/spells';
import { tool, type ToolId } from '../craft/tools';
import { Figure } from '../engine/figure';
import { amberCoat, doorShield } from '../craft/amberwork';
import { drum, mallet } from '../craft/chapelwork';
import type { Assortment, FreeCopies } from '../engine/assortment';
import { frame, now, random } from '../engine/frame';
import { bake, type Part } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

interface Look {
  character: CharacterId;
  weapon: ToolId | 'mallet';
  other?: ToolId | 'doorShield';
  /** What hangs in front of it. */
  wears?: 'drum';
  /** How tall the model is by itself, where a skeleton is 1. */
  scale?: number;
  /** Height of its chest and of its head, at the size it has in the first dungeon. */
  chest: number;
  head: number;
}
const LOOKS: Record<RankId | CaptainId, Look> = {
  minion: { character: 'skeletonMinion', weapon: 'sabre', chest: 1.4, head: 2.2 },
  warrior: { character: 'skeletonWarrior', weapon: 'blade', other: 'boneShield', chest: 1.4, head: 2.2 },
  archer: { character: 'skeletonRogue', weapon: 'crossbow', chest: 1.4, head: 2.2 },
  mage: { character: 'skeletonMage', weapon: 'boneStaff', chest: 1.4, head: 2.6 },
  drummer: { character: 'skeletonMinion', weapon: 'mallet', wears: 'drum', chest: 1.4, head: 2.2 },
  bulwark: {
    ...{ character: 'skeletonWarrior', weapon: 'sabre', other: 'doorShield', chest: 1.4, head: 2.3 },
  },
  grumm: { character: 'skeletonGolem', weapon: 'maul', scale: 0.62, chest: 2.6, head: 4.4 },
  skitter: { character: 'skeletonRogue', weapon: 'dagger', other: 'dagger', chest: 2, head: 3.6 },
  whisper: { character: 'skeletonMage', weapon: 'boneStaff', chest: 2, head: 4 },
};
const COATS = ['chest', 'shoulder', 'head'] as const;
type Coat = (typeof COATS)[number];
type Thing = ToolId | SpellId | 'arrow' | 'shot' | 'drum' | 'mallet' | 'doorShield' | `coat-${Coat}`;
/** What these are made of comes from the halls where they are used. */
const isMadeHere = (id: ToolId | 'mallet' | 'doorShield'): id is 'mallet' | 'doorShield' =>
  id === 'mallet' || id === 'doorShield';
/** Amber on a captain: on which bone, where, how large, and how it is turned. */
const COAT = [
  ['chest', 'chest', [0, 0.55, 0.62], 1.75, [0, 0, 0]],
  ['upperarml', 'shoulder', [0, 0.12, 0], 1.5, [0, 0, 0]],
  ['upperarmr', 'shoulder', [0, 0.12, 0], 1.5, [0, 0, 0]],
  ['head', 'head', [0, 0.95, 0], 1.5, [0, 0, 0]],
] as const;
const HELD = [
  ...new Set(Object.values(LOOKS).flatMap(({ weapon, other }) => (other ? [weapon, other] : [weapon]))),
];
const lookOf = (foe: Foe): Look => LOOKS[foe.captain?.id ?? (foe.kind as RankId)];
/** Where a strike hits it, for the rings and the numbers. */
export const chestOf = (foe: Foe): number => lookOf(foe).chest + foe.body.lift;

/** Right above its head, for the arrow that says who it is about. */
export const headOf = (foe: Foe): number => lookOf(foe).head + foe.body.lift;

/** Amber has some light of its own. */
const GLOWS = new Color().setScalar(1.4);
const ARROW_HEIGHT = 1.25;
const flight = new Matrix4();
/** The model points down. */
const lying = new Matrix4().makeRotationX(-Math.PI / 2);
const ahead = new Matrix4();
/** Smaller than on its sign, and around its own middle. */
const flying = new Matrix4().makeScale(0.8, 0.8, 0.8).multiply(new Matrix4().makeTranslation(0, -0.6, 0));
const UP = new Vector3(0, 1, 0);
const NONE: readonly Arrow[] = [];
/** Arrows of one kind. `model` turns the model so that it points ahead. */
interface Flock {
  copies: FreeCopies;
  slots: number[];
  model: Matrix4;
}

/** Seconds in which the ring of a spell gets as far as it reaches. */
const RING_LIFE = 0.4;

/** The fallen sink into the ground in their last moments. */
const SINKING = { seconds: 0.4, speed: 1.6 };
/** A large one lies on the ground for as long, so it has to sink faster. */
const HEAVY = 2.4;
/** Paces around a foe that it and its long shadow need. */
const ROOM = 4.5;

/** What a foe has in a hand. The hand carries an empty object, and a copy of the thing is drawn there. */
interface Held {
  copies: FreeCopies;
  slot: number;
  hand: Object3D;
  /** For what can get lost. */
  isThere?: () => boolean;
}
interface Shown {
  figure: Figure;
  held: Held[];
}

export class FoesView implements View {
  private readonly stage: Stage;
  private readonly shown = new Map<Foe, Shown>();
  /** All weapons, shields and arrows. They share one material, so together they take one draw call. */
  private readonly things: Assortment<Thing>;
  private readonly arrows: Flock;
  /** Those of the hero. */
  private readonly shots: Flock;
  private readonly spells: Record<SpellId, Flock>;
  /** One for every blow that is on its way. They are used again. */
  private readonly patches: ReturnType<typeof warningPatch>[] = [];

  constructor(stage: Stage) {
    this.stage = stage;
    const { sparks, chips, models } = stage;
    // Their shadows would fall into the ones of the bodies.
    this.things = stage.assortment(
      new Map<Thing, readonly Part[]>([
        ...HELD.flatMap((id) => (isMadeHere(id) ? [] : [[id, bake(tool(models, id))] as const])),
        ['drum', drum()],
        ['mallet', mallet()],
        ['doorShield', doorShield()],
        ...COATS.map((id): [Thing, readonly Part[]] => [`coat-${id}`, amberCoat(id)]),
        ['arrow', bake(models.make('boneArrow', 1.5))],
        ['shot', bake(models.make('arrow', 0.95))],
        ...SPELL_IDS.map((id) => [id, spellParts(id)] as const),
      ]),
      { cast: false },
    );
    this.arrows = { copies: this.things.of('arrow'), slots: [], model: lying };
    this.shots = { copies: this.things.of('shot'), slots: [], model: ahead };
    const spell = (id: SpellId): Flock => ({ copies: this.things.of(id), slots: [], model: flying });
    this.spells = { fire: spell('fire'), ice: spell('ice'), lightning: spell('lightning') };
    stage.on('arrowStops', ({ at: { x, z } }) =>
      chips.burst({ x, y: ARROW_HEIGHT, z }, palette.bones, 5, { speed: 3 }),
    );
    stage.on('foeRises', ({ foe }) => {
      const { x, z } = foe.body.position;
      const large = foe.isBoss ? 2 : 1;
      stage.dust({ x, y: 0.2, z }, 12 * large, 0.4);
      chips.burst({ x, y: 0.3, z }, palette.earth, 14 * large, { up: 6 });
      const soul = foe.captain ? [palette.captains[foe.captain.id].glow] : palette.soul;
      sparks.burst({ x, y: 0.4, z }, soul, 10 * large, { speed: 2 * large, up: 4 });
      if (foe.isBoss) stage.shake(0.3);
    });
    stage.on('struck', ({ foe, damage, perfect, weak, blocked }) => {
      const { x, z } = foe.body.position;
      const y = chestOf(foe);
      stage.shake(perfect ? 0.18 : 0.08);
      chips.burst({ x, y: y - 0.2, z }, palette.bones, perfect ? 16 : 9, { speed: 5 });
      const colors = perfect ? [palette.gold, palette.goldLight] : palette.white;
      sparks.burst({ x, y, z }, colors, perfect ? 12 : 5, { speed: 5 });
      const at = stage.toScreen(x + random(-0.3, 0.3), y + 0.9, z);
      const text = String(Math.round(damage * 10));
      if (at) pops.emit('float', { ...at, text, tone: perfect ? 'perfect' : weak ? 'weak' : 'damage' });
      if (blocked) sparks.burst({ x, y, z }, palette.armor, 10, { speed: 5, up: 2 });
    });
    stage.on('foeFalls', ({ foe }) => {
      const { x, z } = foe.body.position;
      if (foe.called) sparks.burst({ x, y: 1, z }, [palette.captains.whisper.glow], 14, { speed: 2, up: 5 });
      if (!foe.isBoss) return;
      stage.shake(0.5);
      sparks.burst({ x, y: 2, z }, palette.bossFalls, 50, { speed: 9, up: 8, life: 1.2 });
    });
    stage.on('spellBurst', ({ at: { x, z }, spell, radius }) => {
      const colors = palette.spells[spell];
      sparks.burst({ x, y: 1.1, z }, colors, 16, { speed: 5, up: 3 });
      // As far as it reaches, close to the ground.
      const n = Math.round(radius * 9);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const [dx, dz] = [Math.sin(a), Math.cos(a)];
        const from = { x: x + dx * 0.4, y: 0.35, z: z + dz * 0.4 };
        const speed = radius / RING_LIFE;
        sparks.add(from, colors[i % colors.length]!, {
          velocity: [dx * speed, spell === 'fire' ? 1.6 : 0.3, dz * speed],
          size: 0.3,
          life: RING_LIFE,
        });
      }
    });
    stage.on('spellJumped', ({ from, to }) => {
      const steps = Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) * 5);
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        const off = i % 4 < 2 ? 0.16 : -0.16;
        const at = { x: lerp(from.x, to.x, k) + off, y: 1.2 + off, z: lerp(from.z, to.z, k) - off };
        sparks.add(at, palette.spells.lightning[i % 2]!, { velocity: [0, 0, 0], size: 0.26, life: 0.28 });
      }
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
    const { stage } = this;
    const foes = stage.game.trip?.foes ?? [];
    for (const [foe, { figure, held }] of this.shown) {
      if (foes.includes(foe)) continue;
      stage.root.remove(figure.object);
      for (const { copies, slot } of held) copies.remove(slot);
      this.shown.delete(foe);
    }
    let used = 0;
    for (const foe of foes) {
      const { figure, held } = this.shown.get(foe) ?? this.show(foe);
      figure.update();
      if (foe.dead && foe.remains < SINKING.seconds) {
        const speed = SINKING.speed * (foe.isBoss ? HEAVY : 1);
        figure.object.position.y = (foe.remains - SINKING.seconds) * speed;
      }
      // A skeleton takes draw calls behind the camera, too.
      const visible = stage.sees(figure.object.position, ROOM * foe.size);
      figure.object.visible = visible;
      if (visible) figure.object.updateWorldMatrix(false, true);
      for (const { copies, slot, hand, isThere } of held)
        if (visible && (!isThere || isThere())) copies.pose(slot, 0, 0, 0, hand.matrixWorld);
        else copies.hide(slot);
      for (const warning of foe.warnings) this.mark(used++, warning);
      if (foe.captain && !foe.dead) this.glow(foe, figure);
    }
    for (; used < this.patches.length; used++) this.patches[used]!.visible = false;
    this.fly(this.arrows, stage.game.trip?.arrows);
    const shots = stage.game.trip?.shots ?? [];
    const flying = shots.find((shot) => shot.spell)?.spell ?? null;
    this.fly(this.shots, flying ? NONE : shots);
    for (const id of SPELL_IDS) this.fly(this.spells[id], id === flying ? shots : NONE);
    // A spell leaves its color in the air, and everything that is perfect gold.
    for (const { x, z, perfect, spell } of shots) {
      const at = { x, y: ARROW_HEIGHT, z };
      if (spell && now(50)) stage.sparks.burst(at, palette.spells[spell], 2, { speed: 0.9, up: 0.3 });
      if (perfect && now(40)) stage.sparks.burst(at, [palette.goldLight], 1, { speed: 0.4, up: 0 });
    }
    for (const foe of foes) {
      if (!foe.chill || foe.dead || !now(7)) continue;
      const { x, z } = foe.body.position;
      const at = { x: x + random(-0.5, 0.5), y: random(0.2, chestOf(foe)), z: z + random(-0.5, 0.5) };
      stage.sparks.add(at, palette.spells.ice[1], { velocity: [0, -0.5, 0], size: 0.14, life: 0.6 });
    }
  }
  dispose(): void {
    for (const { geometry, material } of this.patches) {
      geometry.dispose();
      material.dispose();
    }
  }

  private fly({ copies, slots, model }: Flock, arrows: readonly Arrow[] = NONE): void {
    arrows.forEach(({ x, z, previous, heading }, i) => {
      slots[i] ??= copies.add(0, 0, 0);
      flight.makeRotationAxis(UP, heading).multiply(model);
      copies.pose(
        slots[i],
        lerp(previous.x, x, frame.alpha),
        ARROW_HEIGHT,
        lerp(previous.z, z, frame.alpha),
        flight,
      );
    });
    for (let i = arrows.length; i < slots.length; i++) copies.hide(slots[i]!);
  }

  private mark(i: number, { x, z, heading, radius, inner, half, filled, spread }: Warning): void {
    let patch = this.patches[i];
    if (!patch) {
      patch = warningPatch();
      this.patches.push(patch);
      this.stage.stand(patch);
    }
    patch.visible = true;
    patch.position.set(x, 0.06, z);
    patch.rotation.z = heading;
    patch.scale.set(half || radius, radius, 1);
    const { uniforms } = patch.material;
    uniforms.filled!.value = Math.min(1, filled);
    uniforms.inner!.value = inner / radius;
    uniforms.line!.value = half ? 1 : 0;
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
    if (!id && foe.kind !== 'mage') return;
    const { stage } = this;
    const at = { x, y: 0.2, z };
    if (!id || id === 'whisper') {
      if (id) stage.shake(0.12);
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

  private show(foe: Foe): Shown {
    const { models } = this.stage;
    const { character, weapon, other, wears, scale = 1 } = lookOf(foe);
    const figure = new Figure(models, foe.body, character);
    figure.object.scale.setScalar(foe.size * scale);
    const held = [this.give(figure, 'right', weapon)];
    if (other) held.push(this.give(figure, 'left', other));
    if (other === 'doorShield') {
      const shield = held.at(-1)!;
      shield.copies.tint(shield.slot, GLOWS);
      shield.isThere = () => foe.shield && !foe.dead;
    }
    if (foe.captain?.hasCoat) held.push(...this.cover(foe, figure));
    if (wears) {
      // It hangs in front of the ribs, from a strap around the neck.
      const hand = new Object3D();
      hand.position.set(0, 0.72, 0.5);
      hand.rotation.x = 0.35;
      figure.object.add(hand);
      const copies = this.things.of(wears);
      held.push({ copies, slot: copies.add(0, 0, 0), hand });
    }
    // A copy of somebody has no shadow, which is how to tell it from the real one.
    if (foe.copyOf) figure.object.traverse((part) => void (part.castShadow = false));
    this.stage.stand(figure.object);
    const shown = { figure, held };
    this.shown.set(foe, shown);
    return shown;
  }
  /** Amber on its shoulders, chest and head, until light melts it. */
  private cover(foe: Foe, { object }: Figure): Held[] {
    return COAT.flatMap(([name, thing, at, size, turn]): Held[] => {
      const bone = object.getObjectByName(name);
      if (!bone) return [];
      const hand = new Object3D();
      hand.position.set(at[0], at[1], at[2]);
      hand.rotation.set(turn[0], turn[1], turn[2]);
      hand.scale.setScalar(size);
      bone.add(hand);
      const copies = this.things.of(`coat-${thing}`);
      const slot = copies.add(0, 0, 0);
      copies.tint(slot, GLOWS);
      return [{ copies, slot, hand, isThere: () => !!foe.captain?.hasCoat }];
    });
  }
  private give(figure: Figure, side: 'right' | 'left', thing: ToolId | 'mallet' | 'doorShield'): Held {
    const copies = this.things.of(thing);
    const hand = new Object3D();
    figure.hold(side, hand);
    return { copies, slot: copies.add(0, 0, 0), hand };
  }
}
