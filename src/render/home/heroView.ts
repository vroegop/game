import { Group, type Object3D, Vector3 } from 'three';
import {
  entries,
  GEAR_IDS,
  GOOD_IDS,
  isLight,
  isToolSlot,
  isWood,
  itemInfo,
  type GearId,
} from '../../core/data';
import { showsCircle } from '../../app/circles';
import { damp } from '../../core/math';
import { hitsNeeded } from '../../core/home/plants';
import { goods } from '../craft/goods';
import { dial } from '../craft/marks';
import { dressed, undress } from '../craft/outfit';
import { ROD_TIP, tool } from '../craft/tools';
import { snore } from './snore';
import { Figure } from '../engine/figure';
import { frame, now, smooth } from '../engine/frame';
import { bake, build, isSolidMesh } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

const isGear = (id: string): id is GearId => (GEAR_IDS as string[]).includes(id);
/** A higher stack would cover the hero. */
const MOST_ON_BACK = 10;
const tip = new Vector3();

/** The hero on the island, with the backpack, the tool in hand and the ring under what they work on. */
export class HeroView implements View {
  private readonly stage: Stage;
  private readonly figure: Figure;
  private readonly pack = new Group();
  private readonly ring = dial();
  private packed = '';
  private held = '';
  private dressedFor: string;
  private item: Group | null = null;
  /** How far the arms are around a hen. */
  private embraces = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    const { game, models } = stage;
    const { hero } = game.home;
    this.dressedFor = `${game.player.items.version}`;
    this.figure = new Figure(models, hero, dressed(models, game.player));
    stage.stand(this.figure.object);
    // Carried, so it is as high as the hero is.
    stage.standAt(this.figure.object.position, this.pack);
    stage.lay(this.ring);
    const celebrate = () =>
      stage.sparks.burst(this.chest(), [palette.gold, palette.goldLight], 24, { up: 5 });
    stage.on('levelUp', () =>
      stage.sparks.burst(this.chest(), [palette.gold, palette.goldLight, palette.goldDeep], 22, { up: 6 }),
    );
    stage.on('toolMade', celebrate);
    stage.on('capeWorn', ({ cape }) => cape && celebrate());
    stage.on('forged', ({ item, worn }) => {
      const { slot } = itemInfo(item);
      if (worn && !isToolSlot(slot)) stage.sparks.burst(this.chest(), palette.armor, 30, { speed: 6, up: 6 });
    });
  }

  update(): void {
    const { home } = this.stage.game;
    if (home.night.now === 'bed') snore(this.stage, home.hero);
    // Nobody sees their own head.
    const isSeen = this.stage.eyes < 0.8;
    this.pack.visible = !home.night.now && isSeen && !home.smithy.hot;
    this.figure.object.visible = isSeen;
    this.getDressed();
    this.takeInHand();
    this.figure.update();
    this.embraces = damp(this.embraces, home.catching.carried ? 1 : 0, 12, frame.delta);
    this.figure.embrace(this.embraces);
    this.carry();
    if (home.walking && now(6 * home.walking)) {
      const { x, z } = this.figure.object.position;
      this.stage.dust({ x, y: 0.1, z }, 1, 0.15);
    }
    const { show, part } = this.ring.material.uniforms;
    const target = home.isPlanning || !home.playing || !showsCircle('work') ? null : home.target;
    if (target) {
      // Around the earth at the edge of a hollow.
      const isHollow = target.type === 'rock' && target.whole > 1;
      this.ring.position.set(target.x, 0.05, target.z);
      this.ring.scale.setScalar(isHollow ? target.r * 1.3 + 0.15 : target.r + 0.42);
      part!.value += (target.hits / hitsNeeded(target) - part!.value) * smooth(14);
    }
    show!.value += ((target ? 1 : 0) - show!.value) * smooth(14);
    this.ring.visible = show!.value > 0.01;
  }

  private chest() {
    const { x, z } = this.figure.object.position;
    return { x, y: 1.6, z };
  }
  /** Puts on what the player chose. */
  private getDressed(): void {
    const { player, home } = this.stage.game;
    const isSmith = home.smithy.isWorking;
    const key = `${player.items.version}${isSmith ? 'smith' : ''}`;
    if (key === this.dressedFor) return;
    this.dressedFor = key;
    const old = this.figure.wear(dressed(this.stage.models, player, isSmith));
    if (old) undress(old);
  }
  private takeInHand(): void {
    const { home, player } = this.stage.game;
    const holding = home.night.now ? null : home.holding;
    const tier =
      holding === 'rod'
        ? player.rod
        : holding && (isGear(holding) || holding === 'bow' || holding === 'staff')
          ? player.gear[holding]
          : 1;
    const key = holding ? `${holding}${tier}` : '';
    if (key === this.held) return;
    this.held = key;
    const item = holding ? tool(this.stage.models, holding, tier) : null;
    this.figure.hold('right', holding === 'bow' ? null : item);
    this.figure.hold('left', holding === 'bow' ? item : null);
    this.item = item;
  }
  /** Holds the left hand out to a place in the world. Returns where the hand is then. */
  holdOut(to: Vector3, part: number, at: Vector3): Vector3 {
    this.figure.reach(to, part);
    return this.figure.handAt('left', at);
  }
  /** Where the hero holds a rope. */
  hand(at: Vector3): Vector3 {
    return this.figure.handAt('right', at);
  }
  /** Where the line leaves the rod. */
  rodTip(): Vector3 {
    tip.set(...ROD_TIP);
    return this.item ? this.item.localToWorld(tip) : tip;
  }

  /**
   * What has to go to a chest shows on the hero's back. Bait and other small things stay in the backpack, so
   * they would hang there forever. It is merged, so ten logs are one mesh.
   */
  private carry(): void {
    const { game, models } = this.stage;
    const { pack } = game.player.stock;
    const heavy = entries(pack).filter(([good, n]) => n > 0 && !isLight(good));
    const key = heavy.join();
    if (key !== this.packed) {
      this.packed = key;
      this.pack.traverse((node: Object3D) => isSolidMesh(node) && node.geometry.dispose());
      this.pack.clear();
      const stack = new Group();
      const list = GOOD_IDS.filter((good) => !isLight(good))
        .flatMap((good) => Array<typeof good>(pack[good] ?? 0).fill(good))
        .slice(-MOST_ON_BACK);
      list.forEach((good, i) => {
        const item = goods(models, good);
        const log = isWood(good);
        item.scale.multiplyScalar(log ? 0.92 : 0.6);
        const slot = new Group().add(item);
        if (log) slot.rotation.y = Math.PI / 2;
        slot.position.set(log ? 0 : ((i % 2) - 0.5) * 0.1, Math.floor(i / 2) * 0.34, -(i % 2) * 0.38);
        stack.add(slot);
      });
      this.pack.add(build(bake(stack)));
    }
    const { position, rotation } = this.figure.object;
    this.pack.position.set(
      position.x - Math.sin(rotation.y) * 0.55,
      0.95 + position.y,
      position.z - Math.cos(rotation.y) * 0.55,
    );
    this.pack.rotation.set(0, rotation.y, Math.sin(frame.time * 9) * 0.03 * game.home.walking);
  }
}
