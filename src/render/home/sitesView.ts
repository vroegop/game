import { Color, Matrix4, Mesh, MeshLambertMaterial, Quaternion, Vector3 } from 'three';
import { PROP_IDS, ROCK_KINDS, type PropId, type RockKind } from '../../core/data';
import { type Prop, regionAt } from '../../core/home/layout';
import { hitsNeeded, type Rock } from '../../core/home/plants';
import { crackOver } from '../craft/crack';
import {
  formation,
  type FormationSize,
  hollow,
  hollowOf,
  LOOKS_OF_LARGE,
  type Piece,
  rubble,
  wholeOf,
} from '../craft/formation';
import { LAMP, propParts } from '../craft/mining';
import { glowingPaint } from '../craft/village';
import type { Assortment, FreeCopies } from '../engine/assortment';
import type { Copies } from '../engine/flock';
import { frame, now, smooth } from '../engine/frame';
import type { Part } from '../engine/geometry';
import { PALE } from './groundView';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { formSize, scaleOf } from './hollows';
import { SIGNS_FROM } from './overviewView';

/** A formation, such as `ore large 1`. */
type FormId = `${RockKind} ${FormationSize} ${number}`;
type LookId =
  | `${FormId} ${number}`
  | `${FormId} whole`
  | `${RockKind} ${'large' | 'small'} ${'hollow' | 'dent' | 'rubble' | 'chips'}`
  | `${RockKind} ${PropId}`;

/** One piece of a formation in the world. */
interface Chunk {
  readonly piece: Piece;
  readonly parts: readonly { copies: FreeCopies; slot: number }[];
}
interface Shown {
  readonly form: FormId;
  /** All of it in one shape, until the first blow. Then there are chunks instead. */
  readonly whole: Chunk['parts'] | null;
  /** The pieces that are there, by their number. */
  readonly chunks: Map<number, Chunk>;
  /** The edge of earth around it, and the stones there or what is left of it. */
  readonly ground: { parts: Chunk['parts']; isEmpty: boolean } | null;
  /** The piece that the hero works on, and the one that breaks after it when that is clear already. */
  loose: number | null;
  next: number | null;
}
interface Cracked {
  readonly chunk: Chunk;
  /** One over each piece, and how much of it to draw while it grows. */
  readonly lines: readonly { mesh: Mesh; grownTo: (part: number) => number }[];
  age: number;
  /** The last blow, which fades away. */
  jolt: number;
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
/** Seconds that a broken piece lies there, and how long it takes to go. */
const FALL = { stays: 0.55, goes: 0.3, gravity: 17 } as const;

/** A crack grows in so many seconds, and the piece trembles so far, so often. */
const CRACK = { grows: 0.32, far: 0.022, speed: 40, every: 1.15, part: 0.4 } as const;

/** How much the hero hides behind them, in paces. */
const BEHIND = { far: 2.4, wide: 1.15 } as const;

const tint = new Color();
const land = new Color();
const pose = new Matrix4();
/** The same with the place of the rock in the world. */
const posed = new Matrix4();
const step = new Matrix4();
const spin = new Quaternion();
const spot = new Vector3();
const UP = new Vector3(0, 1, 0);

/**
 * Everything to mine, and what miners left beside it. A formation is as many pieces as it has loads, and the piece
 * that breaks off is one that lies on top and close to the hero. All of it shares one painted material, so it is one
 * draw call. Only what is close to the picture is there.
 */
export class SitesView implements View {
  private readonly stage: Stage;
  private readonly light = { value: new Color(0) };
  private readonly material: MeshLambertMaterial;
  private readonly things: Assortment<LookId>;
  private readonly forms = new Map<FormId, readonly Piece[]>();
  private readonly rocks = new Map<Rock, Shown>();
  /** Which pieces of a rock are gone, for as long as the game runs. A save only knows how many. */
  private readonly gone = new Map<Rock, Set<number>>();
  private readonly props = new Map<Prop, ShownProp>();
  private version = -1;
  /** The ground that the rocks were put on. */
  private ground = -1;
  /** The crack through the piece that is about to break and the one beside it. */
  private crack: Cracked | null = null;
  private readonly cracks = new MeshLambertMaterial({ name: 'crack', vertexColors: true });
  private ready = { left: 0, right: 0, top: 0, bottom: 0 };

  constructor(stage: Stage) {
    this.stage = stage;
    this.material = glowingPaint(this.light);
    const looks = new Map<LookId, readonly Part[]>();
    const { material } = this;
    for (const kind of ROCK_KINDS) {
      for (const size of ['large', 'small', 'loose'] as const) {
        // Stars are never large.
        if (kind === 'star' && size === 'large') continue;
        for (let look = 0; look < (size === 'large' && kind !== 'crystal' ? LOOKS_OF_LARGE : 1); look++) {
          const form: FormId = `${kind} ${size} ${look}`;
          const pieces = formation(kind, size, look);
          this.forms.set(form, pieces);
          pieces.forEach(({ shape }, i) => looks.set(`${form} ${i}`, [[shape, material]]));
          looks.set(`${form} whole`, [[wholeOf(pieces), material]]);
        }
      }
      for (const size of ['large', 'small'] as const) {
        const open = hollowOf(kind, size);
        looks.set(`${kind} ${size} hollow`, [[hollow(open, false), material]]);
        looks.set(`${kind} ${size} dent`, [[hollow(open, true), material]]);
        looks.set(`${kind} ${size} rubble`, [[rubble(kind, size, true), material]]);
        looks.set(`${kind} ${size} chips`, [[rubble(kind, size, false), material]]);
      }
      for (const id of PROP_IDS)
        looks.set(
          `${kind} ${id}`,
          propParts(stage.models, id, kind).map(([geometry]) => [geometry, material] as const),
        );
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
    this.rend();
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
  /** Where the piece is that breaks next, above the ground, or null when nothing of it shows. */
  looseAt(rock: Rock): Vector3 | null {
    const shown = this.open(rock);
    const chunk = shown && this.pick(rock, shown);
    if (!chunk) return null;
    const at = place(chunk.piece.at, rock);
    at.y += this.footOf(rock);
    return at;
  }
  // ---------- Cracks ----------

  /** A piece that is about to break has a crack in it, which goes on in the piece that breaks with it. */
  private rend(): void {
    const { rock } = this.stage.game.home.knack;
    const shown = rock && this.open(rock);
    // A crack that nobody sees is no use, so it never starts behind the hero.
    if (shown && !this.crack) shown.loose = this.choose(rock, shown, null, true);
    const chunk = shown && this.pick(rock, shown);
    if (this.crack && this.crack.chunk !== chunk) this.heal();
    if (!chunk) return;
    this.crack ??= this.split(rock, shown, chunk);
    const { crack, stage } = this;
    crack.age += frame.delta;
    crack.jolt -= crack.jolt * smooth(9);
    const grown = crack.age / CRACK.grows;
    // First through this piece, then through the other one.
    crack.lines.forEach(({ mesh, grownTo }, i) =>
      mesh.geometry.setDrawRange(0, grownTo(Math.min(1, Math.max(0, grown * crack.lines.length - i)))),
    );
    const k = (crack.age % CRACK.every) / (CRACK.every * CRACK.part);
    const tremble = (k < 1 ? Math.sin(k * Math.PI) : 0) * CRACK.far * Math.sin(crack.age * CRACK.speed);
    const away = outward(chunk.piece.at).multiplyScalar(0.05 + crack.jolt * 0.06 + tremble);
    this.lean(rock, chunk, away.x, Math.abs(tremble), away.z, 0.035 + crack.jolt * 0.06 + tremble);
    crack.lines[0]!.mesh.matrix.copy(posed);
    if (k < 1 && now(9)) {
      const at = place(chunk.piece.at, rock);
      stage.chips.burst({ x: at.x, y: at.y + 0.25, z: at.z }, palette.rock[rock.kind], 1, {
        speed: 1.6,
        up: 2,
        size: 0.09,
        spread: 0.35,
      });
    }
  }
  private split(rock: Rock, shown: Shown, chunk: Chunk): Cracked {
    const { stage } = this;
    const beside = this.follow(rock, shown);
    const size = scaleOf(rock);
    const rise = stage.heightAt(rock.x, rock.z) + this.footOf(rock);
    // Everything in the measures of the formation, which the pieces have too.
    const inForm = (at: Vector3) =>
      at
        .sub(spot.set(rock.x, rise, rock.z))
        .applyAxisAngle(UP, -rock.turn)
        .divideScalar(size);
    const eye = inForm(stage.camera.position.clone());
    const a = chunk.piece.at;
    const way = beside ? beside.piece.at.clone().sub(a) : new Vector3(eye.z, 0, -eye.x);
    const lines = [chunk, beside].flatMap((one, i) => {
      if (!one) return [];
      const { shape, grown } = crackOver(one.piece.shape, {
        middle: one.piece.at,
        eye,
        way,
        lip: new Color(palette.veins[rock.kind].rock).lerp(land.set(palette.white), 0.6),
        seed: (rock.index ?? 0) * 7 + rock.loads * 2 + i,
      });
      const mesh = new Mesh(shape, this.cracks);
      mesh.receiveShadow = true;
      mesh.matrixAutoUpdate = false;
      mesh.matrix
        .makeTranslation(rock.x, rise, rock.z)
        .multiply(step.makeRotationY(rock.turn))
        .multiply(step.makeScale(size, size, size));
      shape.setDrawRange(0, 0);
      stage.root.add(mesh);
      return [{ mesh, grownTo: grown }];
    });
    const at = place(a, rock);
    stage.dust({ x: at.x, y: at.y + 0.2, z: at.z }, 5, 0.22);
    stage.chips.burst(at, palette.rock[rock.kind], 9, { speed: 3, up: 3, size: 0.11, spread: 0.4 });
    stage.shake(0.08);
    return { chunk, lines, age: 0, jolt: 1 };
  }
  private heal(): void {
    for (const { mesh } of this.crack?.lines ?? []) {
      this.stage.root.remove(mesh);
      mesh.geometry.dispose();
    }
    this.crack = null;
  }
  dispose(): void {
    this.heal();
    this.cracks.dispose();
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
    const known = this.rocks.get(rock);
    if (known) {
      const left = known.whole ? this.forms.get(known.form)!.length : known.chunks.size;
      const isRight = left === this.piecesOf(rock) && !known.ground?.isEmpty === rock.loads > 0;
      if (isRight) return known;
      this.release(rock, known);
    }
    const gone = this.goneOf(rock, this.forms.get(formOf(rock))!);
    return this.draw(rock, gone, !gone.size);
  }
  /** At the first blow a formation becomes its pieces. */
  private open(rock: Rock): Shown | null {
    const shown = this.rocks.get(rock);
    if (!shown?.whole) return shown ?? null;
    this.release(rock, shown);
    return this.draw(rock, new Set(), false);
  }
  private draw(rock: Rock, gone: ReadonlySet<number>, isWhole: boolean): Shown {
    const form = formOf(rock);
    const pieces = this.forms.get(form)!;
    const chunks = new Map<number, Chunk>();
    const { x, z, turn } = rock;
    const [y, size] = [this.footOf(rock), scaleOf(rock)];
    const add = (look: LookId) => {
      const copies = this.things.of(look);
      return { copies, slot: copies.add(x, y, z, turn, size) };
    };
    const whole = isWhole ? [add(`${form} whole`)] : null;
    if (!whole)
      pieces.forEach((piece, i) => {
        if (!gone.has(i)) chunks.set(i, { piece, parts: [add(`${form} ${i}`)] });
      });
    const isEmpty = rock.loads <= 0;
    const wide = formSize(rock);
    let ground: Shown['ground'] = null;
    if (wide !== 'loose') {
      const edge = add(`${rock.kind} ${wide} ${isEmpty ? 'dent' : 'hollow'}`);
      const region = regionAt(rock.x, rock.z);
      // Earth is lighter where there is snow or sand on it.
      tint.set(palette.bareEarth);
      if (PALE.includes(region)) tint.lerp(land.set(palette.regions[region].grass[0]), 0.55);
      edge.copies.tint(edge.slot, tint);
      ground = { parts: [edge, add(`${rock.kind} ${wide} ${isEmpty ? 'rubble' : 'chips'}`)], isEmpty };
    }
    const shown: Shown = { form, whole, chunks, ground, loose: null, next: null };
    this.rocks.set(rock, shown);
    return shown;
  }
  private release(rock: Rock, { whole, chunks, ground }: Shown): void {
    if (whole) remove(whole);
    for (const { parts } of chunks.values()) remove(parts);
    if (ground) remove(ground.parts);
    this.rocks.delete(rock);
  }
  /** How many pieces of a formation are left. */
  private piecesOf(rock: Rock): number {
    return Math.ceil((this.forms.get(formOf(rock))!.length * rock.loads) / rock.whole);
  }
  /** The pieces that are gone. Those that nobody saw break went from the top down. */
  private goneOf(rock: Rock, pieces: readonly Piece[]): ReadonlySet<number> {
    const missing = pieces.length - this.piecesOf(rock);
    let gone = this.gone.get(rock);
    // After a night there is more of it again.
    if (!gone || gone.size > missing) gone = new Set();
    while (gone.size < missing) gone.add(nextOf(pieces, gone, ({ rank }) => rank)!);
    if (missing) this.gone.set(rock, gone);
    else this.gone.delete(rock);
    return gone;
  }

  // ---------- Work ----------

  /** The piece to break next: high up, and on the side of the hero. */
  private pick(rock: Rock, shown: Shown): Chunk | null {
    if (shown.loose === null || !shown.chunks.has(shown.loose)) shown.loose = this.choose(rock, shown, null);
    return shown.loose === null ? null : (shown.chunks.get(shown.loose) ?? null);
  }
  /** The piece that breaks after the loose one. */
  private follow(rock: Rock, shown: Shown): Chunk | null {
    shown.next = this.choose(rock, shown, shown.loose, true);
    return shown.next === null ? null : (shown.chunks.get(shown.next) ?? null);
  }
  private choose(rock: Rock, shown: Shown, without: number | null, isClear = false): number | null {
    const pieces = this.forms.get(shown.form)!;
    const gone = new Set(pieces.keys());
    for (const i of shown.chunks.keys()) gone.delete(i);
    if (without !== null) gone.add(without);
    const beside = without === null ? null : pieces[without]!.at;
    const { x, z } = this.stage.game.home.hero.position;
    return nextOf(pieces, gone, ({ at, rank, shape }) => {
      // The neighbour of the loose piece, so that one crack goes through both.
      const far = beside ? beside.distanceTo(at) * 2 : 0;
      place(at, rock);
      const worth = rank * 0.75 - Math.hypot(x - spot.x, z - spot.z) - far;
      if (!isClear) return worth;
      // A crack shows best on a wide piece.
      if (!shape.boundingSphere) shape.computeBoundingSphere();
      return worth + shape.boundingSphere!.radius - this.hiddenBy(spot);
    });
  }
  /** More than nothing when the hero stands between the camera and a place. */
  private hiddenBy({ x, z }: Vector3): number {
    const { camera, game } = this.stage;
    const hero = game.home.hero.position;
    const [cx, cz] = [hero.x - camera.position.x, hero.z - camera.position.z];
    const far = Math.hypot(cx, cz);
    const [dx, dz] = [x - hero.x, z - hero.z];
    const behind = (dx * cx + dz * cz) / far;
    const beside = Math.abs(dx * cz - dz * cx) / far;
    return behind > -0.4 && behind < BEHIND.far && beside < BEHIND.wide
      ? 6 * (1 - beside / (2 * BEHIND.wide))
      : 0;
  }
  private hit(rock: Rock): void {
    const { stage } = this;
    const shown = this.open(rock);
    const chunk = shown && this.pick(rock, shown);
    if (!chunk) return;
    const at = place(chunk.piece.at, rock);
    stage.shake(0.06);
    stage.chips.burst(at, palette.rock[rock.kind], 8, { speed: 4 });
    if (rock.kind !== 'stone') stage.sparks.burst(at, palette.oreSpark[rock.kind], 4, { speed: 4 });
    if (this.crack?.chunk === chunk) return void (this.crack.jolt = 1);
    // It comes loose a little more with every blow.
    const done = 1 - rock.hits / hitsNeeded(rock);
    const away = outward(chunk.piece.at).multiplyScalar(0.05 + done * 0.1);
    const lean = 0.03 + done * 0.1;
    stage.tween(0.18, (k) => {
      if (!shown.chunks.has(shown.loose ?? -1) || this.rocks.get(rock) !== shown) return;
      const jolt = Math.sin(k * Math.PI) * 0.09;
      this.lean(rock, chunk, away.x * (1 + jolt * 6), jolt * 0.5, away.z * (1 + jolt * 6), lean + jolt);
    });
  }
  /** Moves one piece of a formation that stands, and leans it outward. */
  private lean(rock: Rock, chunk: Chunk, dx: number, dy: number, dz: number, angle: number) {
    const { at } = chunk.piece;
    const size = scaleOf(rock);
    spin.setFromAxisAngle(spot.set(at.z, 0, -at.x).normalize(), angle);
    pose
      .makeRotationY(rock.turn)
      .multiply(step.makeScale(size, size, size))
      .multiply(step.makeTranslation(at.x + dx, at.y + dy, at.z + dz))
      .multiply(step.makeRotationFromQuaternion(spin))
      .multiply(step.makeTranslation(-at.x, -at.y, -at.z));
    const y = this.footOf(rock);
    for (const { copies, slot } of chunk.parts) copies.pose(slot, rock.x, y, rock.z, pose);
    posed.makeTranslation(rock.x, y + this.stage.heightAt(rock.x, rock.z), rock.z).multiply(pose);
  }

  private loadBreaks(rock: Rock): void {
    const shown = this.open(rock);
    if (!shown) return;
    const { stage } = this;
    while (shown.chunks.size > this.piecesOf(rock)) this.breakOff(rock, shown);
    stage.shake(0.14);
  }
  private breakOff(rock: Rock, shown: Shown): void {
    const { stage } = this;
    const chunk = this.pick(rock, shown);
    if (!chunk) return shown.chunks.clear();
    const i = shown.loose!;
    if (this.crack?.chunk === chunk) this.heal();
    shown.chunks.delete(i);
    shown.loose = shown.next;
    shown.next = null;
    const gone = this.gone.get(rock) ?? new Set();
    this.gone.set(rock, gone.add(i));

    const at = place(chunk.piece.at, rock).clone();
    at.y += this.footOf(rock);
    stage.chips.burst(at, palette.rock[rock.kind], 14, { speed: 5, up: 4, size: 0.16, spread: 0.4 });
    stage.sparks.burst(at, palette.oreSpark[rock.kind], 8, { speed: 4, up: 3 });
    stage.dust(at, 6, 0.3);
    const away = outward(chunk.piece.at).applyAxisAngle(UP, rock.turn);
    // Towards the hero, as if the pick pulled it out.
    const hero = stage.game.home.hero.position;
    away
      .multiplyScalar(0.8)
      .add(spot.set(hero.x - at.x, 0, hero.z - at.z).normalize())
      .normalize();
    this.fall(chunk, rock, at, away);
  }
  /** A broken piece hops off, bounces once, and is gone when its goods are. */
  private fall(chunk: Chunk, rock: Rock, at: Vector3, away: Vector3): void {
    const middle = chunk.piece.at;
    const size = scaleOf(rock);
    const floor = 0.26 * size;
    const speed = away.clone().multiplyScalar(2.1).setY(3.4);
    const axis = new Vector3(away.z, 0, -away.x);
    const seconds = FALL.stays + FALL.goes;
    let [age, turned] = [0, 0];
    this.stage.tween(seconds, (k) => {
      const dt = k * seconds - age;
      age += dt;
      speed.y -= FALL.gravity * dt;
      at.addScaledVector(speed, dt);
      if (at.y < floor && speed.y < 0) {
        if (speed.y < -3) this.stage.dust({ x: at.x, y: 0.1, z: at.z }, 5, 0.3);
        at.y = floor;
        speed.multiplyScalar(0.45);
        speed.y *= speed.y < -1 ? -0.8 : 0;
      }
      turned += dt * Math.hypot(speed.x, speed.z) * 2.4;
      if (k >= 1) return remove(chunk.parts);
      const wide = size * Math.min(1, (seconds - age) / FALL.goes);
      pose
        .makeRotationAxis(axis, turned)
        .multiply(step.makeRotationY(rock.turn))
        .multiply(step.makeScale(wide, wide, wide))
        .multiply(step.makeTranslation(-middle.x, -middle.y, -middle.z));
      for (const { copies, slot } of chunk.parts) copies.pose(slot, at.x, at.y, at.z, pose);
    });
  }
  private breaks(rock: Rock): void {
    const { stage } = this;
    const { x, z, kind } = rock;
    const shown = this.open(rock);
    if (shown) while (shown.chunks.size) this.breakOff(rock, shown);
    this.gone.delete(rock);
    stage.shake(0.22);
    stage.chips.burst({ x, y: 0.7, z }, palette.rock[kind], 22, { speed: 6, up: 5, size: 0.2, spread: 0.7 });
    stage.dust({ x, y: 0.3, z }, 14);
  }
  /** On a slope a stone stands a little deeper, so that no side of it hangs in the air. Deposits lie level. */
  private footOf(rock: Rock): number {
    if (rock.whole > 1) return 0;
    return this.stage.footing(rock, scaleOf(rock) * REACH_OF_FOOT);
  }
}

/** Most of a formation is within so many paces of its middle, before it gets its size. */
const REACH_OF_FOOT = 1.6;

const formOf = (rock: Rock): FormId => {
  const size = formSize(rock);
  const looks = size === 'large' && rock.kind !== 'crystal' ? LOOKS_OF_LARGE : 1;
  return `${rock.kind} ${size} ${(rock.index ?? 0) % looks}`;
};

/** Where a place in a formation is in the world, without the height of the ground. */
function place(at: Vector3, rock: Rock): Vector3 {
  spot.copy(at).multiplyScalar(scaleOf(rock)).applyAxisAngle(UP, rock.turn);
  spot.x += rock.x;
  spot.z += rock.z;
  return spot;
}
const outward = ({ x, z }: Vector3) => new Vector3(x, 0, z).normalize();
function remove(parts: Chunk['parts']): void {
  for (const { copies, slot } of parts) copies.remove(slot);
}
/** The best piece that nothing lies on. */
function nextOf(
  pieces: readonly Piece[],
  gone: ReadonlySet<number>,
  worth: (piece: Piece) => number,
): number | null {
  let best: number | null = null;
  let most = -Infinity;
  for (const isFree of [true, false]) {
    pieces.forEach((piece, i) => {
      if (gone.has(i) || (isFree && piece.under.some((j) => !gone.has(j)))) return;
      const value = worth(piece);
      if (value <= most) return;
      most = value;
      best = i;
    });
    if (best !== null) return best;
  }
  return best;
}
