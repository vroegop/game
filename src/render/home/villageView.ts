import { Color, Group, Mesh, type MeshLambertMaterial, type Object3D, Vector3 } from 'three';
import type { CharacterId } from '../../assets/generated';
import type { CropId, VillagerId } from '../../core/data';
import {
  inVillage,
  isHouse,
  PAVED,
  SQUARE,
  turned,
  VILLAGE_BEDS,
  VILLAGE_JETTY,
  VILLAGE_ROADS,
  VILLAGE_THINGS,
  type HouseId,
  type Place,
  type Standing,
  type VillageThing,
  type VillageTree,
} from '../../core/home/villageLayout';
import { overlay } from '../../app/overlay';
import { distance, lerp, type Vec2 } from '../../core/math';
import { Rng } from '../../core/rng';
import type { MoveId } from '../../core/sim/body';
import { fieldShape, type Patch } from '../craft/field';
import { smithy } from '../craft/forge';
import { farmLooks, farmPiece, SINKS, wateringCan } from '../craft/farm';
import { stall } from '../craft/stall';
import {
  arch,
  beehive,
  bench,
  fence,
  flowerBed,
  flowerBox,
  flowerStall,
  fountain,
  FOUNTAIN,
  garland,
  glaze,
  glowingHouses,
  glowingPaint,
  hen,
  jetty,
  wheelbarrow,
  wildflowers,
  LAMP_HEIGHT,
  lampPost,
  laundry,
  paving,
  signpost,
  slab,
  statue,
  table,
} from '../craft/village';
import { plinth } from '../craft/oldBones';
import { waystone } from '../craft/waystone';
import type { Assortment } from '../engine/assortment';
import { Figure } from '../engine/figure';
import type { Copies } from '../engine/flock';
import { ease, frame, now, random } from '../engine/frame';
import { bake, isSolidMesh, type Part, type SolidMesh } from '../engine/geometry';
import { type ModelId, type Models, seeThrough } from '../engine/models';
import { paint } from '../engine/paint';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { keepOnPage } from './edgeSign';
import { SIGNS_FROM } from './overviewView';

/** Paces from the square to the hero, close by and from above. Further away nothing of it is drawn. */
const DRAWN = 85;
const DRAWN_ABOVE = 175;
/** Detail of large and small things from above, where all of it is in view. */
const FAR_CELLS = 14;
const FAR_CELLS_SMALL = 7;
/** People and lights, which cost more. */
const ALIVE = 62;
const PEOPLE = 40;
const PEOPLE_ABOVE = 80;
/** Room for someone and their shadow at the edge of the page. */
const PERSON = 3.2;

// ---------- What it looks like ----------

const simple = (id: ModelId) => (models: Models) => models.parts(id);
/** Everything that is not a model of the kit under the same name. */
const LOOKS: Partial<Record<VillageThing, (models: Models) => readonly Part[]>> = {
  stall,
  fountain,
  statue,
  arch,
  signpost,
  lampPost,
  bench,
  table,
  flowerStall,
  flowerBox,
  flowerBed,
  fence,
  laundry,
  beehive,
  jetty,
  // The same as at a camp, with the first two upgrades.
  anvil: (models) => smithy(models, 2),
  wheelbarrow,
  wildflowers,
  scarecrow: (models) => farmPiece(models, 'scarecrow'),
  waystone: () => waystone(true),
  plinth: () => plinth(6.8, 3),
  boatOnLand: (models) => bake(models.make('boat', 5)),
};
export const partsOf = (models: Models, id: VillageThing) => (LOOKS[id] ?? simple(id as ModelId))(models);

/** Half as wide and as high as it looks at size 1, for everything that can hide the hero. */
const HIDES: Partial<Record<HouseId | VillageTree | 'arch', readonly [half: number, height: number]>> = {
  townhall: [0.75, 1.9],
  tavern: [0.62, 1.4],
  smithy: [0.66, 1.1],
  market: [0.8, 1],
  cottage: [0.42, 0.93],
  cottageGold: [0.42, 0.93],
  cottageTall: [0.5, 1.28],
  cottageTallGold: [0.5, 1.28],
  stables: [0.9, 0.9],
  treeRound: [1.4, 4],
  treeRoundAutumn: [1.4, 4],
  treeBlock: [1.4, 4],
  treeBlockAutumn: [1.4, 4],
};
/** Things with a small shadow. */
const LOW = new Set<string>([
  ...[
    'wildflowers',
    'flowerBox',
    'flowerBed',
    'fence',
    'bench',
    'table',
    'bush',
    'cask',
    'bucket',
    'lampPost',
  ],
  ...[
    'vegetables',
    'fruit',
    'groceries',
    'openCrate',
    'trough',
    'beehive',
    'wheelbarrow',
    'anvil',
    'laundry',
    'plinth',
  ],
  ...['hen0', 'hen1', 'hen2', 'hen3', 'signpost', 'hay', 'scarecrow'],
]);
/** Things that lie flat need no shadow. */
type Flat = 'paving' | 'slab' | `garland${number}` | 'earth' | `${CropId}${'Young' | 'Ripe'}`;

/** Lines from lamp to lamp. The ones around the fountain have lights, the ones over the road have flags. */
const LINES: readonly (readonly [from: Place, to: Place, lights: boolean])[] = [
  [[-6.2, -3.4], [-5.7, 4.9], true],
  [[6.2, -3.9], [4.7, 6.2], true],
  [[-6.2, -3.4], [5.7, -9.9], false],
  [[-5.5, -10.6], [6.2, -3.9], true],
  [[-5.7, 4.9], [-2.7, 12], false],
  [[4.7, 6.2], [-2.7, 12], true],
  [[-2.7, 12], [3.6, 16.6], false],
  [[3.6, 16.6], [-2.3, 21], true],
];

const PEOPLE_LOOKS: Record<VillagerId, { look: CharacterId; size?: number }> = {
  elder: { look: 'elder' },
  smith: { look: 'werewolf' },
  farmer: { look: 'farmerB' },
  keeper: { look: 'ranger' },
  gardener: { look: 'rogue' },
  girl: { look: 'rogue', size: 0.68 },
  boy: { look: 'ranger', size: 0.62 },
};
/** What they hold while they do something. */
const IN_HAND: Partial<Record<MoveId, (models: Models) => Object3D>> = {
  hammer: (models) => models.make('hammer'),
  dig: (models) => models.make('shovel'),
  pour: () => wateringCan(),
};
/** Chimneys: over the middle of a house at size 1, to its right, up and to its front. */
const CHIMNEYS: Partial<Record<VillageThing, readonly [number, number, number]>> = {
  tavern: [-0.14, 1.4, -0.28],
  cottage: [0, 0.94, -0.35],
  cottageGold: [0, 0.94, -0.35],
  cottageTall: [0.14, 1.29, -0.42],
  cottageTallGold: [0.14, 1.29, -0.42],
  smithy: [0.32, 1.06, 0.02],
};

interface Hider {
  readonly thing: Standing;
  readonly solid: Copies;
  readonly glass: Copies;
  readonly half: number;
  readonly height: number;
  slot: number;
  glassSlot: number | null;
}
/** How high the words of a villager hang. */
const SPEAKS = 2.5;
/** Half as wide as their words get, with some room, in pixels of the interface. */
const HALF_WORDS = 101;

interface Person {
  readonly figure: Figure;
  readonly solid: readonly SolidMesh[];
  holds: MoveId | null;
}
interface Hen extends Vec2 {
  readonly copies: Copies;
  readonly slot: number;
  turn: number;
  goal: Vec2;
  wait: number;
}
/** Where hens walk around. */
const COOP: readonly Place[] = [
  [16, 11.4],
  [-9.4, 31.4],
];

/** Lantern Cove: everything that stands there, its light in the evening, and the people who live in it. */
export class VillageView implements View {
  private readonly stage: Stage;
  /** How bright glass is. */
  private readonly light = { value: new Color() };
  private readonly things: Assortment<VillageThing>;
  /** Without shadows from above, where nobody sees them. */
  private readonly small: Assortment<VillageThing>;
  private readonly glass: Assortment<VillageThing>;
  private readonly flat: Assortment<Flat>;
  private readonly hiders: Hider[] = [];
  private readonly people: Person[];
  private readonly hens: Hen[];
  private readonly materials = new Map<object, MeshLambertMaterial>();
  private halos: (() => void)[] = [];
  private level = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    const { models, game } = stage;
    const houses = models.parts('townhall')[0]![1] as MeshLambertMaterial;
    this.materials.set(houses, glowingHouses(houses, this.light));
    this.materials.set(paint, glowingPaint(this.light));
    const ids = [...new Set(VILLAGE_THINGS.map(({ id }) => id))];
    const looks = new Map(
      ids.map((id) => {
        const parts = this.dress(partsOf(models, id));
        return [id, isHouse(id) ? glaze(parts) : parts] as const;
      }),
    );
    for (let i = 0; i < COOP.length * 2; i++) looks.set(`hen${i}` as VillageThing, this.dress(bake(hen(i))));
    const pick = (low: boolean) => new Map([...looks].filter(([id]) => LOW.has(id) === low));
    this.things = stage.assortment(pick(false), { farCells: FAR_CELLS });
    this.small = stage.assortment(pick(true), { farCells: FAR_CELLS_SMALL });
    const hiding = ids.filter((id) => id in HIDES);
    const clear = new Map<object, Part[1]>();
    this.glass = stage.assortment(
      new Map(
        hiding.map((id) => [
          id,
          looks.get(id)!.map(([geometry, material]) => {
            const see = clear.get(material) ?? seeThrough([[geometry, material]])[0]![1];
            clear.set(material, see);
            return [geometry, see] as const;
          }),
        ]),
      ),
    );
    this.flat = this.layOut();
    this.level = game.home.village.level;
    for (const thing of VILLAGE_THINGS) if (thing.step <= this.level) this.put(thing);
    this.people = game.home.village.people.map(({ id, body }) => {
      const { look, size = 1 } = PEOPLE_LOOKS[id];
      const figure = new Figure(models, body, look);
      figure.object.scale.setScalar(size);
      stage.stand(figure.object);
      const solid: SolidMesh[] = [];
      figure.object.traverse((node) => isSolidMesh(node) && solid.push(node));
      return { figure, solid, holds: null };
    });
    this.hens = COOP.flatMap((place, i) =>
      [0, 1].map((k) => {
        const at = inVillage(place);
        const copies = this.small.of(`hen${i * 2 + k}` as VillageThing);
        return { ...at, copies, slot: copies.add(at.x, 0, at.z), turn: 0, goal: at, wait: k };
      }),
    );
    stage.on('villageGrew', ({ step }) => this.grow(step));
  }

  update(): void {
    const { stage, light, people } = this;
    const { hero, village } = stage.game.home;
    const above = stage.overview > SIGNS_FROM;
    const away = distance(SQUARE, hero.position);
    const drawn = away < (stage.overview ? DRAWN_ABOVE : DRAWN);
    for (const { object } of [this.things, this.small, this.glass, this.flat]) object.visible = drawn;
    for (const mesh of this.small.object.children) mesh.castShadow = !above;
    this.things.lookFrom(above);
    this.small.lookFrom(above);
    const alive = drawn && away < (stage.overview ? DRAWN_ABOVE : ALIVE);
    this.shine(alive);
    people.forEach((person, i) => {
      const { body } = village.people[i]!;
      const { figure } = person;
      figure.object.visible =
        alive &&
        distance(body.position, hero.position) < (stage.overview ? PEOPLE_ABOVE : PEOPLE) &&
        stage.sees({ ...body.position, y: 1 }, PERSON);
      if (!figure.object.visible) return;
      for (const mesh of person.solid) mesh.castShadow = !above;
      const move = body.action?.move;
      const holds = move && move in IN_HAND ? move : null;
      if (holds !== person.holds) {
        person.holds = holds;
        figure.hold('right', holds && IN_HAND[holds]!(stage.models));
      }
      figure.update();
    });
    const speaker = village.speaks?.who.body.position;
    const words = speaker && alive && !above ? stage.toScreen(speaker.x, SPEAKS, speaker.z) : null;
    overlay.place('villager', keepOnPage(words, HALF_WORDS));
    if (!drawn) return;
    const lit = Math.max(0, (stage.glow - 0.4) / 0.6);
    light.value.set(palette.window.lit).multiplyScalar(Math.min(1, lit * 1.7));
    for (const hider of this.hiders) this.uncover(hider, hero.position);
    if (!alive || above) return;
    this.splash();
    this.smoke();
    for (const one of this.hens) this.wander(one, hero.position);
  }
  dispose(): void {
    for (const material of this.materials.values()) material.dispose();
  }

  // ---------- Building it ----------

  /** The same parts, with glass that can shine. */
  private dress(parts: readonly Part[]): readonly Part[] {
    return parts.map(([geometry, material]) => [geometry, this.materials.get(material) ?? material] as const);
  }
  private copies(id: VillageThing): Copies {
    return (LOW.has(id) ? this.small : this.things).of(id);
  }
  private put(thing: Standing): void {
    const { id, x, z, turn, size } = thing;
    const y = id === 'jetty' ? 0 : 0.01;
    const solid = this.copies(id);
    const slot = solid.add(x, y, z, turn, size);
    const hides = HIDES[id as HouseId];
    if (!hides) return;
    const [half, height] = [hides[0] * size, hides[1] * size];
    this.hiders.push({ thing, solid, glass: this.glass.of(id), half, height, slot, glassSlot: null });
  }
  /** Paving, stones on the roads, beds and what grows there, and the lines between the lamps. */
  private layOut(): Assortment<Flat> {
    const looks = new Map<Flat, readonly Part[]>([
      ['paving', paving()],
      ['slab', slab()],
      ['earth', villageFields()],
    ]);
    for (const [look, parts] of farmLooks(this.stage.models))
      if (/(Young|Ripe)$/.test(look)) looks.set(look as Flat, parts);
    LINES.forEach(([from, to, lights], i) => {
      const [a, b] = [from, to].map((place) => {
        const { x, z } = inVillage(place);
        return new Vector3(x - SQUARE.x, LAMP_HEIGHT + 0.42, z - SQUARE.z);
      });
      looks.set(`garland${i}`, bake(garland(a!, b!, lights)));
    });
    const flat = this.stage.assortment(new Map([...looks].map(([id, parts]) => [id, this.dress(parts)])), {
      cast: false,
    });
    flat.of('paving').add(SQUARE.x, 0, SQUARE.z, turned(0));
    LINES.forEach((_, i) => flat.of(`garland${i}`).add(SQUARE.x, 0, SQUARE.z));
    flat.of('earth').add(SQUARE.x, 0, SQUARE.z);
    for (const { x, z, turn, crop, ripe } of VILLAGE_BEDS) {
      flat.of(`${crop}${ripe ? 'Ripe' : 'Young'}`).add(x, -SINKS, z, turn);
    }
    const slabs = flat.of('slab');
    const rng = new Rng(31);
    for (const { half, line } of VILLAGE_ROADS)
      for (let i = 1; i < line.length; i++) {
        const [a, b] = [line[i - 1]!, line[i]!];
        const n = Math.round(distance(a, b) / 1.5);
        for (let k = 0; k < n; k++) {
          const side = rng.range(-0.5, 0.5) * half;
          const [dx, dz] = [(b.x - a.x) / distance(a, b), (b.z - a.z) / distance(a, b)];
          const x = lerp(a.x, b.x, (k + 0.5) / n) - dz * side;
          const z = lerp(a.z, b.z, (k + 0.5) / n) + dx * side;
          if (distance({ x, z }, SQUARE) > PAVED + 0.6)
            slabs.add(x, 0, z, rng.range(0, 6), rng.range(0.85, 1.15));
        }
      }
    return flat;
  }
  /** Something new stands there, with a bounce, dust and sparks. */
  private grow(step: number): void {
    const { stage } = this;
    for (const thing of VILLAGE_THINGS) {
      if (thing.step <= this.level || thing.step > step) continue;
      const { id, x, z, turn, size } = thing;
      const copies = this.copies(id);
      const slot = copies.add(x, 0, z, turn, 0.01);
      stage.dust({ x, y: 0.4, z }, 14, 0.4);
      stage.tween(0.7, (k) => copies.set(slot, x, 0.01, z, turn, Math.max(0.01, size * ease.back(k))));
      stage.sparks.burst({ x, y: 2.4, z }, [palette.gold, palette.goldLight, palette.goldDeep], 26, {
        speed: 5,
        up: 5,
      });
    }
    this.level = step;
    this.shine(false);
  }

  // ---------- Every frame ----------

  /** Lights with a soft glow around them. There is room for only so many in the world, so far away there are none. */
  private shine(alive: boolean): void {
    if (alive === this.halos.length > 0) return;
    for (const off of this.halos) off();
    this.halos = [];
    if (!alive) return;
    const { stage } = this;
    const add = ({ x, z }: Vec2, y: number, size: number) =>
      this.halos.push(stage.halo({ x, y, z }, palette.lamp, size));
    for (const { id, x, z, turn, size } of VILLAGE_THINGS) {
      if (id === 'lampPost') add({ x, z }, LAMP_HEIGHT, 4.2);
      if (id === 'arch')
        for (const side of [-1, 1])
          add({ x: x + Math.cos(turn) * side * 3.1, z: z - Math.sin(turn) * side * 3.1 }, 2.74, 3.4);
      if (isHouse(id) && id !== 'stables' && id !== 'market') {
        const front = HIDES[id]![0] * size;
        add({ x: x + Math.sin(turn) * front, z: z + Math.cos(turn) * front }, size * 0.35, 5);
      }
    }
    const { x, z, heading, length } = VILLAGE_JETTY;
    add({ x: x + Math.sin(heading) * length, z: z + Math.cos(heading) * length }, 2.5, 3.6);
  }
  private splash(): void {
    const { chips } = this.stage;
    const { top, upper, lower } = FOUNTAIN;
    const [light, foam] = [palette.homeSea.shallow, palette.homeSea.foam];
    if (this.level < 3 && now(22))
      chips.burst({ ...SQUARE, y: top }, light, 1, {
        speed: 0.55,
        up: 2.2,
        size: 0.1,
        gravity: 7,
        life: 0.75,
      });
    const over = (r: number, y: number, rate: number, life: number) => {
      if (!now(rate)) return;
      const a = random(0, Math.PI * 2);
      const at = { x: SQUARE.x + Math.sin(a) * r, y, z: SQUARE.z + Math.cos(a) * r };
      chips.burst(at, foam, 1, { speed: 0.25, up: 0.2, size: 0.09, gravity: 5, life });
    };
    over(upper[0], upper[1], 26, 0.55);
    over(random(0.9, lower[0]), lower[1], 7, 0.3);
  }
  private smoke(): void {
    for (const { id, x, z, turn, size } of VILLAGE_THINGS) {
      const chimney = CHIMNEYS[id];
      if (!chimney || !now(1.6)) continue;
      const [right, up, front] = chimney.map((v) => v * size) as [number, number, number];
      const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
      this.stage.chips.burst(
        { x: x + cos * right + sin * front, y: up, z: z - sin * right + cos * front },
        palette.smoke,
        1,
        {
          speed: 0.18,
          up: 1.3,
          size: 0.24,
          gravity: -0.6,
          life: 2.1,
        },
      );
    }
  }
  /** Hens walk around and pick, and run from the hero. */
  private wander(one: Hen, hero: Vec2): void {
    const home = inVillage(COOP[Math.floor(this.hens.indexOf(one) / 2)]!);
    const scared = distance(one, hero) < 1.5;
    if (scared) {
      const a = Math.atan2(one.x - hero.x, one.z - hero.z) + random(-0.5, 0.5);
      one.goal = { x: one.x + Math.sin(a) * 2, z: one.z + Math.cos(a) * 2 };
      one.wait = 0;
    }
    one.wait -= frame.delta;
    let nod = 0;
    if (one.wait > 0) nod = Math.max(0, Math.sin(one.wait * 7)) * 0.05;
    else {
      const [dx, dz] = [one.goal.x - one.x, one.goal.z - one.z];
      const left = Math.hypot(dx, dz);
      const speed = (scared || left > 2.4 ? 2.6 : 0.8) * frame.delta;
      if (left < speed + 0.02) {
        one.wait = random(0.8, 3.5);
        one.goal = { x: home.x + random(-1.9, 1.9), z: home.z + random(-1.9, 1.9) };
      } else {
        one.turn = Math.atan2(dx, dz);
        one.x += (dx / left) * speed;
        one.z += (dz / left) * speed;
        nod = Math.abs(Math.sin(frame.time * 14 + one.slot)) * 0.05;
      }
    }
    one.copies.set(one.slot, one.x, nod, one.z, one.turn, 1.15);
  }
  /** The camera looks from the south-east, so what stands there hides the hero. */
  private uncover(hider: Hider, hero: Vec2): void {
    const { thing, half, height, solid, glass } = hider;
    const [dx, dz] = [thing.x - hero.x, thing.z - hero.z];
    const inFront = (dx + dz) * Math.SQRT1_2;
    const hides =
      inFront > 0 && inFront < half + height * 0.95 && Math.abs(dx - dz) * Math.SQRT1_2 < half + 0.5;
    if (hides === (hider.glassSlot !== null)) return;
    const { x, z, turn, size } = thing;
    if (hides) {
      hider.glassSlot = glass.add(x, 0.01, z, turn, size);
      solid.hide(hider.slot);
    } else {
      glass.remove(hider.glassSlot!);
      hider.glassSlot = null;
      solid.set(hider.slot, x, 0.01, z, turn, size);
    }
  }
}

/** All fields of the village in one shape, seen from the square. */
function villageFields(): readonly Part[] {
  const back = -turned(0);
  const [cos, sin] = [Math.cos(back), Math.sin(back)];
  const patches = VILLAGE_BEDS.map(({ x, z, ripe }): Patch => {
    const [dx, dz] = [x - SQUARE.x, z - SQUARE.z];
    return { x: dx * cos + dz * sin, z: dz * cos - dx * sin, earth: ripe ? 'tilled' : 'wet', rise: 1 };
  });
  return bake(new Group().add(new Mesh(fieldShape(patches).rotateY(-back), paint)));
}
