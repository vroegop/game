import { Color, type MeshLambertMaterial } from 'three';
import { PROP_IDS, ROCK_KINDS, type PropId, type RockKind } from '../../core/data';
import type { Prop } from '../../core/home/layout';
import { hitsNeeded, type Rock } from '../../core/home/plants';
import { LAMP, propParts, ROCK_STEPS, rockParts, stepOf, type RockStep } from '../craft/mining';
import { glowingPaint } from '../craft/village';
import type { Assortment } from '../engine/assortment';
import type { Copies } from '../engine/flock';
import { ease } from '../engine/frame';
import type { Part } from '../engine/geometry';
import type { Stage, Tween, View } from '../engine/stage';
import { palette } from '../palette';
import { SIGNS_FROM } from './overviewView';

type LookId = `${RockKind} ${RockStep | PropId}`;
interface Shown {
  copies: Copies;
  slot: number;
  step: RockStep;
  tween: Tween | null;
}
interface ShownProp {
  copies: Copies;
  slot: number;
  /** Takes its light away. */
  darken: (() => void) | null;
}

/** Paces beyond the picture that are ready, so nothing appears at its edge. */
const AHEAD = 14;
/** Cells of the coarse shapes that show from above. */
const FAR_CELLS = 5;

/**
 * Everything to mine, and what miners left beside it. All kinds in every state share one painted material, so they
 * are one draw call together. Only what is close to the picture is there.
 */
export class SitesView implements View {
  private readonly stage: Stage;
  private readonly light = { value: new Color(0) };
  private readonly material: MeshLambertMaterial;
  private readonly things: Assortment<LookId>;
  private readonly rocks = new Map<Rock, Shown>();
  private readonly props = new Map<Prop, ShownProp>();
  private version = -1;
  /** The ground that the rocks were put on. */
  private ground = -1;
  private ready = { left: 0, right: 0, top: 0, bottom: 0 };

  constructor(stage: Stage) {
    this.stage = stage;
    this.material = glowingPaint(this.light);
    const looks = new Map<LookId, readonly Part[]>();
    const dress = (parts: readonly Part[]) => parts.map(([geometry]) => [geometry, this.material] as const);
    for (const kind of ROCK_KINDS) {
      for (const step of ROCK_STEPS) looks.set(`${kind} ${step}`, dress(rockParts(stage.models, kind, step)));
      for (const id of PROP_IDS) looks.set(`${kind} ${id}`, dress(propParts(stage.models, id, kind)));
    }
    this.things = stage.assortment(looks, { farCells: FAR_CELLS });

    stage.on('rockHit', ({ rock }) => this.hit(rock));
    stage.on('loadBreaks', ({ rock }) => this.loadBreaks(rock));
    stage.on('rockBreaks', ({ rock }) => this.breaks(rock));
  }

  update(): void {
    const { stage, ready } = this;
    const { left, right, top, bottom } = stage.ground;
    const { plants } = stage.game.home;
    this.things.lookFrom(stage.overview > SIGNS_FROM);
    const lit = Math.max(0, (stage.glow - 0.4) / 0.6);
    this.light.value.set(palette.window.lit).multiplyScalar(Math.min(1, lit * 1.7));
    const isInside = left >= ready.left && right <= ready.right && top >= ready.top && bottom <= ready.bottom;
    const ground = stage.relief?.version ?? 0;
    if (isInside && plants.version === this.version && ground === this.ground) return;
    if (ground !== this.ground) for (const [rock, shown] of this.rocks) this.release(rock, shown);
    this.ground = ground;
    this.version = plants.version;
    if (!isInside)
      this.ready = {
        left: left - AHEAD,
        right: right + AHEAD,
        top: top - AHEAD,
        bottom: bottom + AHEAD,
      };
    this.sync();
  }
  dispose(): void {
    this.material.dispose();
  }

  // ---------- Keeping up with the simulation ----------

  private sync(): void {
    const { stage, ready } = this;
    const { plants } = stage.game.home;
    const isClose = ({ x, z }: { x: number; z: number }) =>
      x > ready.left && x < ready.right && z > ready.top && z < ready.bottom;
    const middle = { x: (ready.left + ready.right) / 2, z: (ready.top + ready.bottom) / 2 };
    const reach = Math.hypot(ready.right - ready.left, ready.bottom - ready.top) / 2;
    const rocks = new Set<Rock>(plants.rubble.filter(isClose));
    for (const plant of plants.near.around(middle, reach))
      if (plant.type === 'rock' && isClose(plant)) rocks.add(plant);
    for (const [rock, shown] of this.rocks) if (!rocks.has(rock)) this.release(rock, shown);
    for (const rock of rocks) this.show(rock);

    const props = new Set(plants.props.filter(isClose));
    for (const [prop, { copies, slot, darken }] of this.props) {
      if (props.has(prop)) continue;
      copies.remove(slot);
      darken?.();
      this.props.delete(prop);
    }
    for (const prop of props) {
      if (this.props.has(prop)) continue;
      const { id, kind, x, z, turn } = prop;
      const copies = this.things.of(`${kind} ${id}`);
      const lamp = { x: x + Math.sin(turn) * LAMP.out, y: LAMP.height, z: z + Math.cos(turn) * LAMP.out };
      const darken = id === 'lamp' ? stage.halo(lamp, palette.lamp, 3.4) : null;
      this.props.set(prop, { copies, slot: copies.add(x, 0, z, turn), darken });
    }
  }
  /** Shows a rock as it is now. */
  private show(rock: Rock): Shown {
    const step = stepOf(rock);
    const known = this.rocks.get(rock);
    if (known?.step === step) return known;
    if (known) this.release(rock, known);
    const copies = this.things.of(`${rock.kind} ${step}`);
    const slot = copies.add(rock.x, this.footOf(rock), rock.z, rock.turn, sizeOf(rock));
    const shown: Shown = { copies, slot, step, tween: null };
    this.rocks.set(rock, shown);
    return shown;
  }
  private release(rock: Rock, { copies, slot, tween }: Shown): void {
    this.stage.stop(tween);
    copies.remove(slot);
    this.rocks.delete(rock);
  }

  // ---------- Work ----------

  private hit(rock: Rock): void {
    const { stage } = this;
    const at = { x: rock.x, y: 1.1, z: rock.z };
    stage.shake(0.07);
    stage.chips.burst(at, palette.rock[rock.kind], 10, { speed: 5 });
    if (rock.kind !== 'stone') stage.sparks.burst(at, palette.oreSpark[rock.kind], 5, { speed: 4 });
    const shown = this.rocks.get(rock);
    if (!shown) return;
    // It gives way a little with every blow, and stands firm again at the next load.
    const size = sizeOf(rock);
    const high = size * (0.88 + (0.12 * rock.hits) / hitsNeeded(rock));
    this.move(rock, shown, 0.2, (k) => {
      const squash = Math.sin(k * Math.PI);
      return [size * (1 + squash * 0.07), high * (1 - squash * 0.1)];
    });
  }
  private loadBreaks(rock: Rock): void {
    const { stage } = this;
    const { x, z, kind } = rock;
    stage.shake(0.16);
    stage.chips.burst({ x, y: 1.2, z }, palette.rock[kind], 18, { speed: 6, up: 5, size: 0.18, spread: 0.6 });
    stage.sparks.burst({ x, y: 1.2, z }, palette.oreSpark[kind], 8, { speed: 4, up: 3 });
    const before = this.rocks.get(rock)?.step;
    const shown = this.show(rock);
    if (before !== shown.step) stage.dust({ x, y: 0.4, z }, 12, 0.35);
    const size = sizeOf(rock);
    this.move(rock, shown, 0.35, (k) => {
      const back = ease.back(k);
      return [size * (1.12 - 0.12 * back), size * (0.8 + 0.2 * back)];
    });
  }
  private breaks({ x, z, kind }: Rock): void {
    const { stage } = this;
    stage.shake(0.25);
    stage.chips.burst({ x, y: 1.1, z }, palette.rock[kind], 26, { speed: 7, up: 6, size: 0.2, spread: 0.7 });
    stage.dust({ x, y: 0.3, z }, 14);
  }
  /** On a slope it stands a little deeper, so that no side of it hangs in the air. */
  private footOf(rock: Rock): number {
    return this.stage.footing(rock, sizeOf(rock) * 0.8);
  }
  /** Changes how wide and how high a rock is for a moment. */
  private move(rock: Rock, shown: Shown, seconds: number, at: (k: number) => [number, number]): void {
    const { stage } = this;
    stage.stop(shown.tween);
    shown.tween = stage.tween(seconds, (k) =>
      shown.copies.set(shown.slot, rock.x, this.footOf(rock), rock.z, rock.turn, ...at(k)),
    );
  }
}

/** A vein gets a little smaller with every load. */
const sizeOf = ({ size, loads, whole }: Rock) => (loads ? size * (0.88 + (0.12 * loads) / whole) : size);
