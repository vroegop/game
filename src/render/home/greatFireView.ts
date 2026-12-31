import { Group, type Mesh } from 'three';
import { useGame } from '../../app/store';
import { GREAT_FIRE } from '../../core/data';
import { distance } from '../../core/math';
import { flameOf, greatFire, HEARTH_STONES } from '../craft/greatFire';
import { GreatFlame, Smoke } from '../craft/nature';
import { ease, now, random } from '../engine/frame';
import { build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Colors that fly around at a blow. */
const CHIPS = { mine: palette.stone, chop: palette.wood, hammer: palette.wood, use: palette.embers } as const;
/** Paces from which the flames move. */
const IN_SIGHT = 60;
/** A burning Great Fire shows from the sea. */
const SEEN = 130;
/** When it is lit: first the flames, then the view from above while the mist leaves, and back again. */
const LOOK_UP_AFTER = 4.6;
const LOOK_DOWN_AFTER = 6.5;

/** The heart of the village, after every step of its return. */
export class GreatFireView implements View {
  private readonly stage: Stage;
  private readonly root = new Group();
  private fire = new Group();
  private notes: number;
  /** Stones of the hearth that lie there now. */
  private laid = 0;
  private readonly flame = new GreatFlame();
  private readonly smoke = new Smoke();
  private dark: (() => void)[] = [];

  constructor(stage: Stage) {
    this.stage = stage;
    const { greatFire: fire } = stage.game.home;
    this.root.position.set(fire.x, 0, fire.z);
    this.root.add(this.fire, this.flame.object, this.smoke.object);
    stage.root.add(this.root);
    this.notes = this.asked;
    this.laid = this.brought;
    this.show(fire.step);
    this.kindle(fire.step);

    stage.on('fireFed', () => {
      stage.dust({ x: fire.x, y: 1, z: fire.z }, 2, 0.18);
      this.lay();
    });
    stage.on('fireBlow', ({ at, move }) => {
      stage.chips.burst({ x: at.x, y: 0.7, z: at.z }, CHIPS[move], 10, { speed: 3.6, up: 3.4, size: 0.19 });
      stage.shake(0.06);
    });
    stage.on('fireStep', ({ step }) => this.change(step));
    stage.on('fireLit', () => this.celebrate());
    stage.on('favorDone', () => {
      const { x, z } = fire.board;
      stage.sparks.burst({ x, y: 1.6, z }, [palette.gold, palette.goldLight], 14, { speed: 3, up: 3 });
    });
  }

  update(): void {
    const { stage, flame, smoke, root } = this;
    const { greatFire: fire, hero } = stage.game.home;
    const away = distance(fire, hero.position);
    root.visible = away < (stage.overview || fire.isLit ? SEEN : IN_SIGHT);
    if (!root.visible) return;
    if (this.asked !== this.notes) this.pin();
    if (!smoke.object.visible || away > IN_SIGHT) return;
    smoke.update();
    if (!flameOf(fire.step)) return;
    flame.update();
    if (!now(fire.isLit ? 16 : 5)) return;
    const { y, size } = flameOf(fire.step)!;
    const wide = size * 0.24;
    const at = { x: fire.x + random(-wide, wide), y: y + size * 0.5, z: fire.z + random(-wide, wide) };
    const velocity = [random(-0.6, 0.6), random(1.4, 2.2 + size * 0.5), random(-0.6, 0.6)] as const;
    stage.sparks.add(at, palette.embers, { velocity, size: 0.12 + size * 0.03, life: 1.9, wander: 0.6 });
  }
  dispose(): void {
    this.flame.dispose();
    this.smoke.dispose();
    drop(this.fire);
  }
  /** Notes that hang on the board, or -1 without a board. */
  private get asked(): number {
    const { greatFire, folk } = this.stage.game.home;
    return greatFire.hasBoard ? folk.asking.length : -1;
  }

  private show(step: number): void {
    drop(this.fire);
    this.root.remove(this.fire);
    this.fire = build(greatFire(step, { notes: this.notes, laid: this.laid }));
    this.root.add(this.fire);
  }
  private get brought(): number {
    const { step, part } = this.stage.game.home.greatFire;
    return step === 1 ? Math.floor(part * HEARTH_STONES) : 0;
  }
  /** The hearth rises with every load, and halfway the ashes begin to smoke. */
  private lay(): void {
    const { brought } = this;
    if (brought <= this.laid) return;
    this.laid = brought;
    this.show(1);
    if (!this.smoke.object.visible && brought >= HEARTH_STONES / 2) this.kindle(1);
  }
  /** New notes on the board, or taken off. It is part of the same mesh, which saves two draw calls. */
  private pin(): void {
    this.notes = this.asked;
    this.show(this.stage.game.home.greatFire.step);
  }
  /** Flames, smoke and light as they belong to a step. */
  private kindle(step: number): void {
    const flame = flameOf(step);
    const isLit = step >= GREAT_FIRE.steps.length;
    const { object } = this.flame;
    object.visible = !!flame;
    this.smoke.object.visible = !!flame || this.laid >= HEARTH_STONES / 2;
    for (const out of this.dark) out();
    this.dark = [];
    if (!flame) {
      this.smoke.object.position.y = 0.6;
      this.smoke.object.scale.setScalar(0.5);
      return;
    }
    const { x, z } = this.root.position;
    object.position.y = flame.y;
    object.scale.setScalar(flame.size);
    this.smoke.object.position.y = flame.y + flame.size;
    this.smoke.object.scale.setScalar(isLit ? 2 : 0.8);
    const y = flame.y + flame.size * 0.5;
    this.dark = [this.stage.halo({ x, y, z }, palette.fire, isLit ? 17 : 6.5, true)];
  }

  private change(step: number): void {
    const { stage } = this;
    const { x, z } = this.root.position;
    this.show(step);
    const { fire } = this;
    stage.tween(0.55, (k) => {
      const high = 0.86 + 0.14 * ease.back(k);
      fire.scale.set(2 - high, high, 2 - high);
    });
    stage.shake(0.2);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      stage.dust({ x: x + Math.cos(a) * 2, y: 0.4, z: z + Math.sin(a) * 2 }, 4, 0.42);
    }
    if (step < GREAT_FIRE.steps.length) this.kindle(step);
  }
  private celebrate(): void {
    const { stage, flame } = this;
    const { x, z } = this.root.position;
    this.kindle(GREAT_FIRE.steps.length);
    // The flames climb up the pile.
    const { size } = flameOf(GREAT_FIRE.steps.length)!;
    stage.tween(1.6, (k) => flame.object.scale.setScalar(size * (0.1 + 0.9 * ease.back(k))));
    stage.shake(0.35);
    for (let i = 0; i < 9; i++)
      stage.after(0.5 + i * 0.36, () => {
        const at = { x: x + random(-3.4, 3.4), y: random(4.5, 7.5), z: z + random(-3.4, 3.4) };
        const colors = i % 2 ? palette.forge : palette.greatFire.cloths;
        stage.sparks.burst(at, colors, 24, { speed: 6.5, up: 3 });
      });
    // From above the player sees the mist leave the whole isle.
    const isFree = () => !useGame.getState().sheet && stage.game.home.playing && !stage.game.trip;
    stage.after(LOOK_UP_AFTER, () => {
      if (!isFree() || useGame.getState().overview) return;
      useGame.setState({ overview: true });
      stage.after(LOOK_DOWN_AFTER, () => useGame.setState({ overview: false }));
    });
  }
}
/** The shapes were made for one step only. The paint is shared by everything. */
function drop(group: Group): void {
  for (const mesh of group.children as Mesh[]) mesh.geometry.dispose();
}
