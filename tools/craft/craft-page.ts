/** Browser side of the sheet of models made in code. Runs in headless Chromium, started by sheet.ts. */
import { cowRug } from '../../src/render/craft/cow';
import { pillows, sheepskin } from '../../src/render/craft/game';
import { barnPiece, feed } from '../../src/render/craft/barns';
import { penCorner, penLooks } from '../../src/render/craft/fences';
import { lasso } from '../../src/render/craft/lasso';
import { basket } from '../../src/render/craft/basket';
import { pieceLook } from '../../src/render/craft/pieces';
import { goods } from '../../src/render/craft/goods';
import {
  Box3,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import {
  BONE_IDS,
  BOOK_PAGE_IDS,
  CURIO_IDS,
  GEODE_IDS,
  MINERAL_IDS,
  WOOD_IDS,
  CROP_IDS,
  DUNGEON_IDS,
  PROP_IDS,
  ROCK_KINDS,
  SKILL_IDS,
  STONE_IDS,
  SUIT_IDS,
  type CapeId,
  type HallId,
  FINISH_IDS,
  type StyleId,
  type TreeKind,
} from '../../src/core/data';
import type { Player } from '../../src/core/player';
import { partsOf } from '../../src/core/home/housePlan';
import { dock } from '../../src/render/craft/dock';
import { fieldShape, type Earth, type Patch } from '../../src/render/craft/field';
import { worn } from '../../src/render/craft/gear';
import { farmLooks, SINKS } from '../../src/render/craft/farm';
import { BOWLS, entrance, fireBowl, rubbleStone, rubbleStones } from '../../src/render/craft/entrance';
import { paving } from '../../src/render/craft/cellar';
import { hallParts } from '../../src/render/craft/halls';
import { greatFire } from '../../src/render/craft/greatFire';
import { mineCart } from '../../src/render/craft/mineCart';
import { looseStone } from '../../src/render/craft/stones';
import { propParts } from '../../src/render/craft/mining';
import {
  formation,
  LOOKS_OF_LARGE,
  hollow,
  hollowOf,
  rubble,
  type FormationSize,
} from '../../src/render/craft/formation';
import { flower, hearth, toadstool } from '../../src/render/craft/nature';
import { smithy } from '../../src/render/craft/forge';
import { roof } from '../../src/render/craft/roof';
import { landmark } from '../../src/render/craft/ruins';
import { crossMark, pit, wreckage } from '../../src/render/craft/shore';
import { ship } from '../../src/render/craft/ships';
import { stall } from '../../src/render/craft/stall';
import { styled } from '../../src/render/craft/styles';
import { timber } from '../../src/render/craft/timber';
import { treeParts } from '../../src/render/craft/trees';
import { bee, beesNest, birdsNest, hollowTrunk } from '../../src/render/craft/finds';
import { geode, openGeode } from '../../src/render/craft/geodes';
import { boneStand, diggings, lyingBones, mammoth, mammothPart } from '../../src/render/craft/oldBones';
import { curio } from '../../src/render/craft/curios';
import { inCase } from '../../src/render/craft/woodland';
import { elderHeart, elderTree } from '../../src/render/craft/elderTree';
import { VILLAGE_THINGS } from '../../src/core/home/villageLayout';
import { hen } from '../../src/render/craft/village';
import { partsOf as villageParts } from '../../src/render/home/villageView';
import { waystone } from '../../src/render/craft/waystone';
import { HerdMesh } from '../../src/render/engine/animals';
import { capeParts, masterBanner } from '../../src/render/craft/capes';
import { dressed } from '../../src/render/craft/outfit';
import { orderModel } from '../../src/render/craft/finish';
import { cabinet, exhibit, heroStatue, orderBook } from '../../src/render/craft/glory';
import { build, type Part } from '../../src/render/engine/geometry';
import { loadModels, type Models } from '../../src/render/engine/models';
import { paint } from '../../src/render/engine/paint';
import { looks, palette } from '../../src/render/palette';

const STYLES: readonly StyleId[] = [
  'timber',
  'oak',
  'willow',
  'amberwood',
  'stone',
  'blossom',
  'golden',
  'ice',
  'frostpine',
  'starwood',
];
const behind = (make: () => Object3D) => () => {
  const object = make();
  object.rotation.y = Math.PI + 0.55;
  return new Group().add(object);
};
/** The first house in one style, with its roof beside it. */
function house(style: StyleId): Group {
  const group = new Group();
  for (const { id, x, z, turn } of partsOf({ x: 0, z: 0, turn: 0 })) {
    const role = id === 'door' ? 'door' : 'wall';
    const piece = build(style === 'timber' ? timber(role) : styled(style, role));
    piece.position.set(x, 0, z);
    piece.rotation.y = (turn * Math.PI) / 2;
    group.add(piece);
  }
  const top = roof(
    [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ],
    style,
  );
  return group.add(top);
}

/** Everything that no picture in the interface shows. */
function subjects(models: Models): Record<string, () => Object3D> {
  const of = (parts: readonly Part[]) => () => build(parts);
  const looks = new Map(farmLooks(models));
  const patch = (x: number, z: number, earth: Earth): Patch => ({ x, z, earth, rise: 1 });
  const inBed =
    ([earth, ...names]: [Earth, ...string[]], shape: readonly (readonly [number, number])[] = [[0, 0]]) =>
    () => {
      const patches = shape.map(([x, z]) => patch(x * 2, z * 2, earth));
      const group = new Group().add(new Mesh(fieldShape(patches), paint));
      for (const { x, z } of patches)
        for (const name of names) {
          const plants = build(looks.get(name as never)!);
          plants.position.set(x, name === 'weeds' ? 0 : -SINKS, z);
          group.add(plants);
        }
      return group;
    };
  return {
    ...Object.fromEntries(palette.petals.map((_, i) => [`flower ${i + 1}`, of(flower(i))])),
    toadstool: of(toadstool(models)),
    hearth: of(hearth(models)),
    'wild crop': () => new Group().add(build(looks.get('mound')!), build(looks.get('potatoRipe')!)),
    weeds: inBed(['dry', 'weeds']),
    'field of any shape': inBed(
      ['tilled', 'carrotRipe'],
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [0, 1],
        [0, 2],
        [1, 2],
        [2, 3],
      ],
    ),
    'field in every state': () =>
      new Group().add(
        new Mesh(
          fieldShape([
            patch(0, 0, 'dry'),
            patch(2, 0, 'tilled'),
            patch(4, 0, 'wet'),
            patch(0, 2, 'tilled'),
            patch(2, 2, 'wet'),
            patch(4, 2, 'dry'),
          ]),
          paint,
        ),
      ),
    seeds: inBed(['tilled', 'seeds']),
    sprouts: inBed(['wet', 'sprouts']),
    ...Object.fromEntries(
      CROP_IDS.flatMap((id) => [
        [`${id} young`, inBed(['wet', `${id}Young`])],
        [`${id} ripe`, inBed(['tilled', `${id}Ripe`])],
      ]),
    ),
    'find bees': toCamera(of(beesNest())),
    'find bee': of(bee()),
    'find nest': of(birdsNest()),
    'find hollow': toCamera(of(hollowTrunk(models))),
    ...Object.fromEntries(GEODE_IDS.map((id) => [`geode ${id}`, of(geode(id))])),
    ...Object.fromEntries(MINERAL_IDS.map((id) => [`mineral ${id}`, toCamera(of(openGeode(id)))])),
    ...Object.fromEntries(CURIO_IDS.map((id) => [`curio ${id}`, () => curio(id)])),
    ...Object.fromEntries(
      (
        [
          'geode',
          'farstone',
          'starstone',
          'heartwood',
          'honey',
          'mushroom',
          'syrup',
          'mushroomsoup',
          'honeycake',
          'waffles',
        ] as const
      ).map((id) => [`got ${id}`, () => goods(models, id)]),
    ),
    ...Object.fromEntries(
      (['saptree', 'elderclock', 'mushroomlamp', 'crystalcase', 'tuskarch'] as const).map((id) => [
        `made ${id}`,
        of(pieceLook(models, id).parts),
      ]),
    ),
    'made full case': () =>
      new Group().add(
        build(pieceLook(models, 'crystalcase').parts),
        ...MINERAL_IDS.map((id) => build(inCase(id))),
      ),
    'bones mammoth': of(mammoth()),
    'bones stand': () =>
      new Group().add(build(boneStand()), ...BONE_IDS.slice(0, 4).map((id) => build(mammothPart(id)))),
    ...Object.fromEntries(
      BONE_IDS.map((id) => [`lying ${id}`, () => new Group().add(build(diggings()), build(lyingBones(id)))]),
    ),
    ...Object.fromEntries(
      WOOD_IDS.map((id) => [
        `elder ${id}`,
        toCamera(() => new Group().add(build(elderTree(models, id)), build(elderHeart(id, 0.5)))),
      ]),
    ),
    ...Object.fromEntries(
      (['round', 'oak', 'willow', 'palm', 'starPine'] satisfies TreeKind[]).map((kind) => [
        `tree ${kind}`,
        of(treeParts(models, kind)),
      ]),
    ),
    ...Object.fromEntries(
      ROCK_KINDS.flatMap((kind) =>
        (['large', 'small', 'loose'] satisfies FormationSize[]).flatMap((size) =>
          [1, 0.6, 0.25].flatMap((left) =>
            Array.from({ length: size === 'large' ? LOOKS_OF_LARGE : 1 }, (_, look) => [
              `formation ${kind} ${size} ${look} ${left}`,
              () => {
                const pieces = [...formation(kind, size, look)].sort((a, b) => a.at.y - b.at.y);
                const there = pieces.slice(0, Math.ceil(pieces.length * left));
                const list = there.map(({ shape }) => shape);
                if (size !== 'loose') {
                  const edge = hollow(hollowOf(kind, size), false).clone();
                  const color = edge.getAttribute('color');
                  const earth = new Color(palette.bareEarth);
                  for (let i = 0; i < color.count; i++)
                    color.setXYZ(
                      i,
                      color.getX(i) * earth.r,
                      color.getY(i) * earth.g,
                      color.getZ(i) * earth.b,
                    );
                  list.push(edge, rubble(kind, size, false));
                }
                return build(list.map((shape) => [shape, paint] as const));
              },
            ]),
          ),
        ),
      ),
    ),
    ...Object.fromEntries(
      ROCK_KINDS.map((kind) => [`rubble ${kind}`, of([[rubble(kind, 'large', true), paint]])]),
    ),
    ...Object.fromEntries(PROP_IDS.map((id) => [`mining ${id}`, of(propParts(models, id, 'ore'))])),
    ...Object.fromEntries(STONE_IDS.map((id) => [`gemstone ${id}`, () => looseStone(id)])),
    ...Object.fromEntries(
      ([0, 1, 2, 3] as const).map((fill) => [
        `minecart ${fill}`,
        of(mineCart(fill, fill === 3 ? ['amber', 'jade', 'amethyst'] : [])),
      ]),
    ),
    waystone: of(waystone(false)),
    'waystone awake': of(waystone(true)),
    ...Object.fromEntries(
      (['wallantlers', 'antlerlamp', 'silverstag'] as const).map((id) => [
        id,
        of(pieceLook(models, id).parts),
      ]),
    ),
    ...Object.fromEntries([0, 1, 2, 3, 4].map((n) => [`anvil ${n}`, of(smithy(models, n))])),
    wreckage: of(wreckage()),
    pit: of(pit()),
    cross: of(crossMark()),
    stall: of(stall(models)),
    dock: of(dock(models)),
    raft: () => ship(models, 'raft', 1),
    sailboat: () => ship(models, 'sailboat', 1),
    brig: () => ship(models, 'brig', 3),
    ...Object.fromEntries(
      DUNGEON_IDS.flatMap((id) =>
        [0, 1].map((left) => [
          `entrance ${id} ${left ? 'full' : 'clear'}`,
          () => {
            const group = new Group().add(build(entrance(models, id)));
            for (const { at, size, turn, tilt } of left ? rubbleStones(id) : []) {
              const stone = build(rubbleStone(id));
              stone.position.set(...at);
              stone.rotation.set(tilt, turn, 0);
              stone.scale.setScalar(size);
              group.add(stone);
            }
            for (const { x, z } of left ? [] : BOWLS) {
              const bowl = build(fireBowl(id));
              bowl.position.set(x, 0, z);
              group.add(bowl);
            }
            group.rotation.y = Math.PI / 4;
            return new Group().add(group);
          },
        ]),
      ),
    ),
    'hall cellar floor': of(paving({ r: 15.2, star: 4 })),
    'hall cellar channel': of(paving({ r: 10, gap: [1.9, 4.6] })),
    ...Object.fromEntries(
      (Object.keys(palette.halls) as HallId[]).flatMap((hall) =>
        [...hallParts(models, hall)].map(([id, parts]) => [`hall ${hall} ${id}`, of(parts)]),
      ),
    ),
    ...Object.fromEntries(
      [0, 1, 2, 3, 4].map((n) => [`lighthouse ${n}`, of(landmark(models, 'lighthouse', n))]),
    ),
    ...Object.fromEntries([0, 2].map((n) => [`mill ${n}`, of(landmark(models, 'mill', n))])),
    'mine 0': of(landmark(models, 'mine', 0)),
    'mine built': of(landmark(models, 'mine', 1, true)),
    'wreck 2': of(landmark(models, 'wreck', 2)),
    'oak 0': of(landmark(models, 'oak', 0)),
    'oak 4': of(landmark(models, 'oak', 4)),
    ...Object.fromEntries(
      (['golden', 'blossom', 'frost'] as const).flatMap((fire) =>
        [0, 2, 3, 4, 5, 6].map((n) => [`fire ${fire} ${n}`, of(greatFire(n, { fire, notes: 2 }))]),
      ),
    ),
    ...Object.fromEntries([0, 2, 4, 5, 6].map((n) => [`fire ${n}`, of(greatFire(n, { notes: 3 }))])),
    ...Object.fromEntries(
      [...new Set(VILLAGE_THINGS.map(({ id }) => id))].map((id) => [
        `village ${id}`,
        of(villageParts(models, id)),
      ]),
    ),
    ...Object.fromEntries(
      (['sword4', 'sword6', 'sword8', 'hoe2'] as const).map((id) => [
        `orders ${id}`,
        () => {
          const g = new Group();
          const woods = [...WOOD_IDS];
          FINISH_IDS.forEach((finish, i) => {
            const one = orderModel(models, id, { finish, wood: woods[i]! });
            one.position.x = i * 1.1;
            g.add(one);
          });
          return g;
        },
      ]),
    ),
    'order book': () => orderBook(),
    'village hen': () => hen(0),
    ...Object.fromEntries(
      (['henhouse', 'sheepfold', 'cowshed'] as const).map((id) => [id, of(barnPiece(id))]),
    ),
    feed: of(feed()),
    'piece woolrug': of(sheepskin()),
    'piece pillows': of(pillows(models)),
    'piece cowrug': of(cowRug()),
    ...Object.fromEntries(penLooks().map(([id, parts]) => [`pen ${id}`, of(parts)])),
    lasso: () => lasso(),
    'pen corner': () => penCorner(),
    ...Object.fromEntries(
      ([null, 'egg', 'wool', 'milk', 'carrot', 'wheat', 'pumpkin'] as const).map((good) => [
        `basket ${good ?? 'empty'}`,
        of(basket(models, good)),
      ]),
    ),
    ...Object.fromEntries(
      (
        [
          'egg',
          'wool',
          'omelette',
          'cake',
          'charcoal',
          'sand',
          'venison',
          'antler',
          'silverantler',
          'venisonroast',
          'gamepie',
          'feather',
          'chicken',
          'mutton',
          'featherarrow',
          'roastchicken',
          'chickensoup',
          'muttonstew',
        ] as const
      ).map((id) => [`good ${id}`, () => goods(models, id)]),
    ),
    ...Object.fromEntries(
      (['cow', 'sheep', 'hen', 'deer', 'stag'] as const).flatMap((id) =>
        (
          [
            ['idle', 0],
            ['graze', 0.5],
            ['walk', 0.25],
            ['run', 0.3],
            ['look', 0.2],
          ] as const
        ).flatMap(([clip, at], i) => [
          [
            `animal ${id} ${clip}`,
            () => {
              const coats = palette.coats[id];
              const herd = new HerdMesh(models.animals[id], [coats[i % coats.length]!]);
              herd.mesh.frustumCulled = false;
              herd.play(0, clip, { from: at });
              herd.update(0);
              if (id === 'sheep' && clip === 'look') herd.wool(0, 0);
              return herd.object;
            },
          ],
        ]),
      ),
    ),
    ...Object.fromEntries(
      SUIT_IDS.flatMap((id) =>
        [0, Math.PI].map((turn) => [
          `suit ${id}${turn ? ' behind' : ''}`,
          () => {
            const object = build([worn(models, id)]);
            object.rotation.y = turn + 0.5;
            return object;
          },
        ]),
      ),
    ),
    ...Object.fromEntries(
      ([...SKILL_IDS, 'collector', 'keeper'] satisfies CapeId[]).flatMap((id) => [
        [`cape ${id}`, behind(of(capeParts(id, false)))],
        [`cape ${id} master`, behind(of(capeParts(id, true)))],
        [
          `hero ${id}`,
          behind(() =>
            // As a cape hangs on somebody.
            dressed(models, {
              items: { worn: { plate: { id: 'plate5' } }, hideHelmet: false },
              cape: { id, isMaster: true },
            } as unknown as Player),
          ),
        ],
        [`banner ${id}`, of(masterBanner(id))],
      ]),
    ),
    ...Object.fromEntries(BOOK_PAGE_IDS.map((page) => [`exhibit ${page}`, of(exhibit(models, page))])),
    cabinet: of([...cabinet(), ...BOOK_PAGE_IDS.flatMap((page) => exhibit(models, page))]),
    'cabinet empty': of(cabinet()),
    ...Object.fromEntries([1, 2, 3, 4].map((n) => [`statue ${n}`, of(heroStatue(models, n))])),
    ...Object.fromEntries(STYLES.map((style) => [`house ${style}`, () => house(style)])),
  };
}

/** Turns the front (+z) to the camera. */
const toCamera = (make: () => Object3D) => () => {
  const object = make();
  object.rotation.y = Math.PI / 4;
  return new Group().add(object);
};

export interface CraftOptions {
  filter: string;
  cell: number;
  columns: number;
}
/** Draws everything that matches, from the side and height of the camera in the game. */
async function renderCraft({ filter, cell, columns }: CraftOptions): Promise<string[]> {
  const models = await loadModels();
  const pattern = new RegExp(filter, 'i');
  const all = Object.entries(subjects(models)).filter(([name]) => pattern.test(name));
  const rows = Math.ceil(all.length / columns);
  const renderer = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(columns * cell, rows * cell);
  renderer.setScissorTest(true);
  renderer.shadowMap.enabled = true;
  document.body.style.position = 'relative';
  document.body.append(renderer.domElement);
  const { day } = looks;
  const report: string[] = [];
  all.forEach(([name, make], i) => {
    const object = make();
    const sun = new DirectionalLight(day.sun, day.sunPower);
    const scene = new Scene().add(object, new HemisphereLight(day.up, day.down, day.fill), sun);
    scene.background = new Color(palette.homeLand.grass[0]);
    scene.updateMatrixWorld(true);
    const box = new Box3().setFromObject(object, true);
    const center = box.getCenter(new Vector3());
    const radius = box.getSize(new Vector3()).length() / 2;
    const camera = new PerspectiveCamera(32, 1, radius / 10, radius * 20);
    camera.position.copy(center).add(new Vector3(1, 1.05, 1).setLength(radius / Math.sin(0.27)));
    camera.lookAt(center);
    const [x, y, z] = day.angle;
    sun.position.copy(center).add(new Vector3(x, y, z).setLength(radius * 4));
    sun.target.position.copy(center);
    scene.add(sun.target);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(1024);
    sun.shadow.normalBias = radius * 0.01;
    Object.assign(sun.shadow.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      near: radius,
      far: radius * 8,
    });
    const [column, row] = [i % columns, Math.floor(i / columns)];
    renderer.setViewport(column * cell, (rows - 1 - row) * cell, cell, cell);
    renderer.setScissor(column * cell, (rows - 1 - row) * cell, cell, cell);
    renderer.render(scene, camera);
    let triangles = 0;
    object.traverse((node) => {
      const { geometry } = node as Mesh;
      if (geometry) triangles += (geometry.index ?? geometry.getAttribute('position')).count / 3;
    });
    report.push(`${name}: ${Math.round(triangles)}`);
    const label = document.createElement('div');
    label.textContent = name;
    label.style.cssText = `position:absolute;left:${column * cell}px;top:${(row + 1) * cell - 20}px;width:${cell}px;text-align:center;font:12px sans-serif;color:#1d1238`;
    document.body.append(label);
  });
  return report;
}

Object.assign(window, { renderCraft });
