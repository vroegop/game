/** Browser side of the interface pictures. Runs in headless Chromium, started by build.ts. */
import {
  Box3,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Object3D,
  OrthographicCamera,
  Scene,
  Vector3,
  WebGLRenderer,
} from 'three';
import { FIRE_PICTURES } from '../../src/app/names';
import { PICTURE_IDS, type PictureId } from '../../src/assets/pictures';
import {
  FIRE_IDS,
  FISH_IDS,
  GOOD_IDS,
  isGreatCape,
  isToolSlot,
  ITEM_IDS,
  itemInfo,
  PIECE_IDS,
  pieceInfo,
  STYLED,
  type CapeId,
  CURIOS,
  MINERALS,
  type BoneId,
  type CurioId,
  type MineralId,
  type WoodId,
  type FishId,
  type GoodId,
  type PieceId,
  type Tier,
  DUNGEONS,
  isDungeon,
  type DungeonId,
} from '../../src/core/data';
import { seaStone } from '../../src/render/craft/pebbles';
import { block, shapes } from '../../src/render/craft/block';
import { BOWL_FIRE, BOWLS, entrance, fireBowl } from '../../src/render/craft/entrance';
import { capeParts } from '../../src/render/craft/capes';
import { curio } from '../../src/render/craft/curios';
import { elderHeart, elderTree } from '../../src/render/craft/elderTree';
import { birdsNest, hollowTrunk } from '../../src/render/craft/finds';
import { openGeode } from '../../src/render/craft/geodes';
import { powderKeg } from '../../src/render/craft/mining';
import { diggings, lyingBones, mammothHead, mammothPart } from '../../src/render/craft/oldBones';
import { chart } from '../../src/render/craft/chart';
import { dock } from '../../src/render/craft/dock';
import { book, orderBook } from '../../src/render/craft/glory';
import { pictureOfField } from '../../src/render/craft/farm';
import { fishOf } from '../../src/render/craft/fish';
import { lantern } from '../../src/render/craft/lantern';
import { spellMark } from '../../src/render/craft/spells';
import { goods, needle } from '../../src/render/craft/goods';
import { HerdMesh } from '../../src/render/engine/animals';
import { lasso } from '../../src/render/craft/lasso';
import { penCorner } from '../../src/render/craft/fences';
import { basket } from '../../src/render/craft/basket';
import { mineCart, mineLift } from '../../src/render/craft/mineCart';
import { pieceLook, type LookId } from '../../src/render/craft/pieces';
import { board, flameOf, greatFire, heart } from '../../src/render/craft/greatFire';
import { GreatFlame } from '../../src/render/craft/nature';
import { LOOKS_OF } from '../../src/render/home/helpersView';
import { crossMark, trunk } from '../../src/render/craft/shore';
import { ship } from '../../src/render/craft/ships';
import { itemModel } from '../../src/render/craft/gear';
import { roof } from '../../src/render/craft/roof';
import { timber } from '../../src/render/craft/timber';
import { treeParts } from '../../src/render/craft/trees';
import { waystone } from '../../src/render/craft/waystone';
import { tool } from '../../src/render/craft/tools';
import { bake, build } from '../../src/render/engine/geometry';
import { type AnimalId, loadModels, type Models, tint } from '../../src/render/engine/models';
import { LOOKS } from '../../src/render/home/sceneryView';
import { palette } from '../../src/render/palette';

type Direction = readonly [number, number, number];
const USUAL: Direction = [1, 0.9, 1.5];
const FLAT: Direction = [0.7, 0.5, 1.5];

/** Of people, only the head and shoulders. The number is the part of them that is left out. */
const PORTRAITS: Partial<Record<PictureId, number>> = {
  fern: 0.45,
  bram: 0.45,
  trader: 0.45,
  poppy: 0.45,
  torben: 0.45,
  wren: 0.45,
  kiri: 0.45,
  idris: 0.45,
  hana: 0.45,
  moss: 0.45,
  nils: 0.45,
  runa: 0.45,
  rattle: 0.5,
  grumm: 0.58,
  skitter: 0.42,
  whisper: 0.42,
};

function house(): Group {
  const group = new Group();
  const put = (id: 'wall' | 'door', x: number, z: number, turned: boolean) => {
    const piece = build(timber(id));
    piece.position.set(x, 0, z);
    piece.rotation.y = turned ? Math.PI / 2 : 0;
    group.add(piece);
  };
  for (const k of [1, 3]) {
    put('wall', k, 0, false);
    put('wall', 0, k, true);
    put('wall', 4, k, true);
  }
  put('door', 1, 4, false);
  put('wall', 3, 4, false);
  group.add(
    roof([
      [1, 1],
      [3, 1],
      [1, 3],
      [3, 3],
    ]),
  );
  return group;
}

/** Stones in the sea with a lantern on top, for the harbor. */
function breakwater(models: Models): Group {
  const group = new Group();
  for (const [x, z, size] of [
    [-1.7, 0.7, 1.1],
    [-0.6, 0, 1.4],
    [0.7, 0.1, 1.5],
    [1.8, 0.8, 1.1],
    [0, 1, 0.9],
  ] as const) {
    const stone = build(seaStone());
    stone.scale.setScalar(size * 0.75);
    stone.position.set(x, 0, z);
    stone.rotation.y = x * 2;
    group.add(stone);
  }
  const { post } = palette;
  block(group, shapes.cylinder, { color: post, at: [0.1, 2.4, 0], size: [0.13, 3, 0.13] });
  block(group, shapes.box, { color: post, at: [0.55, 3.75, 0], size: [1.3, 0.16, 0.16] });
  group.add(lantern(models, [1, 3.68, 0], 1.1));
  return group;
}

function backpack(): Group {
  const group = new Group();
  const { wood, gold, sail, styles, grip } = palette;
  block(group, shapes.box, { color: wood[0], at: [0, 1, 0], size: [1.5, 1.8, 0.85], worn: 0.22 });
  // The flap, which hangs over the front.
  block(group, shapes.box, { color: wood[2], at: [0, 1.62, 0.07], size: [1.64, 0.72, 1.02], worn: 0.2 });
  block(group, shapes.box, { color: wood[2], at: [0, 0.6, 0.5], size: [1, 0.72, 0.42], worn: 0.12 });
  for (const x of [-0.42, 0.42]) {
    block(group, shapes.box, { color: grip, at: [x, 1.3, 0.56], size: [0.17, 0.95, 0.1], worn: 0.03 });
    block(group, shapes.box, { color: gold, at: [x, 1.12, 0.6], size: [0.28, 0.24, 0.1], worn: 0.04 });
  }
  // A blanket on top, held by the same straps.
  block(group, shapes.cylinder, {
    color: styles.blossom.petals[0],
    ends: sail.cloth,
    at: [0, 2.3, 0],
    size: [0.34, 2, 0.34],
    turn: [0, 0, Math.PI / 2],
    worn: 0.08,
  });
  for (const x of [-0.42, 0.42])
    block(group, shapes.cylinder, {
      color: grip,
      at: [x, 2.3, 0],
      size: [0.37, 0.17, 0.37],
      turn: [0, 0, Math.PI / 2],
    });
  return group;
}

const tilted = (object: Object3D) => {
  object.rotation.z = -0.6;
  return new Group().add(object);
};

/** What the sea brings: a crate in the sand with driftwood. */
function flotsam(models: Models): Group {
  const group = new Group();
  const crate = models.make('crate', 1.3);
  crate.rotation.set(0.1, 0.5, 0.12);
  const barrel = models.make('barrel', 0.5);
  barrel.position.set(-0.95, 0, -0.5);
  const log = models.make('woodLog', 0.8);
  log.position.set(0.3, 0, 1);
  log.rotation.y = 0.3;
  return group.add(crate, barrel, log);
}
function treasureMap(models: Models): Group {
  const cross = build(crossMark(), false);
  cross.scale.setScalar(0.42);
  cross.position.set(0.32, 0.12, 0.05);
  return new Group().add(models.make('treasureMap'), cross);
}

/** A way down with its fires burning, without the bones that lie around. */
function crypt(models: Models, id: DungeonId): readonly [Object3D, Direction] {
  const group = new Group().add(build(entrance(models, id)));
  const { flame } = palette.halls[DUNGEONS[id].hall];
  for (const { x, z } of BOWLS) {
    const bowl = build(fireBowl(id));
    bowl.position.set(x, 0, z);
    const fire = new GreatFlame(false, [flame[0], flame[0], flame[1], flame[1]]);
    fire.object.position.set(x, BOWL_FIRE, z);
    fire.object.scale.setScalar(0.75);
    group.add(bowl, fire.object);
  }
  return [group, [0.32, 0.3, 1.5]];
}

function subject(models: Models, id: PictureId): readonly [Object3D, Direction] {
  const handTool = /^(axe|pick|hoe|sword|staff)([1-8])$/.exec(id);
  if (handTool) {
    const made = tool(
      models,
      handTool[1] as 'axe' | 'pick' | 'hoe' | 'sword' | 'staff',
      Number(handTool[2]) as Tier,
    );
    return [tilted(made), [0.2, 0.25, 1.5]];
  }
  const worn = ITEM_IDS.find((item) => item === id && !isToolSlot(itemInfo(item).slot));
  if (worn) return [itemModel(models, worn), [0.45, 0.16, 1.5]];
  const bow = /^bow([2-8])$/.exec(id);
  if (bow) {
    const made = tool(models, 'bow', Number(bow[1]) as Tier);
    made.rotation.x = Math.PI / 2;
    return [tilted(new Group().add(made)), [0.2, 0.25, 1.5]];
  }
  const rod = /^rod([2-4])$/.exec(id);
  if (rod) return [tilted(tool(models, 'rod', Number(rod[1]) as Tier)), [1.5, 0.3, 0.2]];
  const animal = /^(hen|sheep|cow|deer|stag)([1-3]?)$/.exec(id === 'whitestag' ? 'stag2' : id);
  if (animal) {
    const who = animal[1] as AnimalId;
    const herd = new HerdMesh(models.animals[who], [palette.coats[who][Number(animal[2])]!]);
    herd.mesh.frustumCulled = false;
    herd.play(0, 'idle');
    herd.update(0);
    return [herd.object, [0.85, 0.4, 1.5]];
  }
  const below = id.replace('dungeon-', '');
  if (below !== id && isDungeon(below)) return crypt(models, below);
  const cape = /^cape([A-Z][a-z]+)(Master)?$/.exec(id);
  if (cape) {
    const which = cape[1]!.toLowerCase() as CapeId;
    const made = build(capeParts(which, !!cape[2] || isGreatCape(which)));
    made.rotation.y = Math.PI;
    return [new Group().add(made), [0.3, 0.35, 1.5]];
  }
  if (/^statue[2-4]$/.test(id)) return [build(pieceLook(models, id as LookId).parts), [0.55, 0.4, 1.5]];
  if (id === 'statue' || id === 'showcase' || id.startsWith('banner'))
    return [build(pieceLook(models, id as LookId).parts), [0.55, 0.4, 1.5]];
  if (id.startsWith('elder-')) {
    const wood = id.slice(6) as WoodId;
    return [build([...elderTree(models, wood), ...elderHeart(wood, 0)]), [0.12, 0.3, 1.5]];
  }
  if (id.startsWith('bone-')) {
    const bone = id.slice(5) as BoneId;
    const isSmall = bone === 'neck' || bone === 'tail';
    return [build(isSmall ? lyingBones(bone) : mammothPart(bone)), [-0.35, isSmall ? 0.9 : 0.25, 1.5]];
  }
  if (id in MINERALS) return [build(openGeode(id as MineralId)), [0.15, 0.75, 1.5]];
  if (id in CURIOS) return [curio(id as CurioId), [0.35, 0.5, 1.5]];
  switch (id) {
    case 'nest':
      return [build(birdsNest()), [0.3, 1, 1.5]];
    case 'hollowtrunk':
      return [build(hollowTrunk(models)), [0.25, 0.3, 1.5]];
    case 'powderkeg':
      return [powderKeg(), [0.3, 0.4, 1.5]];
    case 'bones':
      return [build([...lyingBones('ribs'), ...diggings()]), [0.3, 0.7, 1.5]];
    case 'mammoth':
      return [mammothHead(), [0.5, 0.25, 1.5]];
    case 'orderbook':
      return [orderBook(), [0.3, 1.1, 1.5]];
    case 'book':
      return [book(), [0.5, 0.9, 1.5]];
    case 'fern':
      return [models.character('farmerA'), [0.35, 0.15, 1.5]];
    case 'bram':
      return [models.character('farmerB'), [0.35, 0.15, 1.5]];
    case 'poppy':
    case 'torben':
    case 'wren':
    case 'kiri':
    case 'idris':
    case 'hana':
    case 'moss':
    case 'nils':
    case 'runa':
      return [models.character(LOOKS_OF[id]), [0.35, 0.15, 1.5]];
    case 'greatfire':
    case 'sunbowl':
    case 'lanterntree':
    case 'icecrown': {
      const of = FIRE_IDS.find((fire) => FIRE_PICTURES[fire] === id)!;
      const fire = build(greatFire(6, { fire: of, bench: false }));
      const { y, size } = flameOf(6, of)!;
      const flame = new GreatFlame(false, palette.greatFire[of].flames);
      flame.object.position.y = y;
      flame.object.scale.setScalar(size);
      return [new Group().add(fire, flame.object), [1, 0.45, 1.5]];
    }
    case 'waystone':
      return [build(waystone(true)), [0.9, 0.35, 1.2]];
    case 'village':
      return [models.make('townhall'), [0.55, 0.45, 1.5]];
    case 'board':
      return [build(bake(board(3))), [0.5, 0.25, 1.5]];
    case 'heart':
      return [build(heart()), [0.25, 0.15, 1.5]];
    case 'trader':
      return [models.character('hoarder'), [0.35, 0.15, 1.5]];
    case 'flotsam':
      return [flotsam(models), [1, 0.8, 1.5]];
    case 'treasuremap':
      return [treasureMap(models), [0.25, 1.4, 1.1]];
    case 'trunk': {
      const { body, lid } = trunk(models, 1);
      lid.rotation.x = -1.3;
      const gems = models.make('gemPile', 1.1);
      gems.position.y = 0.32;
      return [body.add(gems), [0.8, 0.9, 1.5]];
    }
    case 'boneShield':
      return [tool(models, 'boneShield'), [0.3, 0.15, 1.5]];
    case 'boneBow':
      return [tilted(tool(models, 'crossbow')), [0.4, 0.9, 1.5]];
    case 'boneStaff':
      return [tilted(tool(models, 'boneStaff')), [0.2, 0.25, 1.5]];
    case 'spellFire':
      return [spellMark('fire'), [0.25, 0.1, 1.5]];
    case 'spellIce':
      return [spellMark('ice'), [0.25, 0.1, 1.5]];
    case 'spellLightning':
      return [spellMark('lightning'), [0.25, 0.1, 1.5]];
    case 'needle':
      return [needle(models), [0.3, 0.3, 1.5]];
    case 'shovel':
      return [tilted(models.make('shovel')), [1.2, 0.3, 1.2]];
    case 'grumm':
      return [models.character('skeletonGolem'), [0.35, 0.1, 1.5]];
    case 'skitter':
      return [models.character('skeletonRogue'), [0.35, 0.1, 1.5]];
    case 'whisper':
      return [models.character('skeletonMage'), [0.35, 0.1, 1.5]];
    case 'dungeon':
      return crypt(models, 'cellar');
    case 'rattle':
      return [models.character('skeletonMinion'), [0.35, 0.1, 1.5]];
    case 'house':
      return [house(), [1, 0.8, 1.5]];
    case 'tree':
      return [models.make('treeRound'), USUAL];
    case 'hammer':
      return [models.make('hammer'), USUAL];
    case 'sabre':
      return [models.make('sabre'), USUAL];
    case 'map':
      return [build(chart()), [0.25, 0.3, 1.5]];
    case 'minecart':
      return [build(mineCart(3, ['amber', 'aquamarine', 'amethyst'])), USUAL];
    case 'basket':
      return [build(basket(models, 'egg')), USUAL];
    case 'pen':
      return [penCorner(), [0.45, 0.5, 1.5]];
    case 'lasso':
      return [lasso(), USUAL];
    case 'minelift':
      return [build(mineLift()), USUAL];
    case 'lighthouse':
    case 'mill':
    case 'mine':
      return [build(LOOKS[id].parts(models)), USUAL];
    case 'greatoak':
      return [build(LOOKS.oak.parts(models)), USUAL];
    case 'treeOak':
    case 'seedOak':
      return [build(treeParts(models, 'oak')), USUAL];
    case 'treeWillow':
    case 'seedWillow':
      return [build(treeParts(models, 'willow')), USUAL];
    case 'treeFrostpine':
    case 'seedFrostpine':
      return [build(treeParts(models, 'snowPine')), USUAL];
    case 'treeStarwood':
    case 'seedStarwood':
      return [build(treeParts(models, 'starPine')), USUAL];
    case 'treeAmberwood':
    case 'seedAmberwood':
      return [build(treeParts(models, 'autumnRound')), USUAL];
    case 'wreck':
      return [build(LOOKS[id].parts(models)), [1.5, 0.7, 0.5]];
    case 'dock':
      return [build(dock(models)), [1.2, 0.9, 1.2]];
    case 'raft':
      return [ship(models, 'raft', 0), [1.3, 0.7, 1.2]];
    case 'sailboat':
      return [ship(models, 'sailboat', 0), [1.4, 0.55, 1.1]];
    case 'brig':
      return [ship(models, 'brig', 1), [1.4, 0.55, 1.1]];
    case 'harbor':
      return [breakwater(models), [1.2, 0.8, 1.2]];
    case 'pack':
      return [backpack(), [0.7, 0.5, 1.5]];
    case 'can':
      return [tool(models, 'can'), [0.3, 0.5, 1.5]];
    case 'field':
      return [pictureOfField(models), USUAL];
    case 'well':
    case 'scarecrow':
      return [build(pieceLook(models, id).parts), [0.6, 0.45, 1.5]];
    case 'rod':
      return [tilted(models.make('rod')), [1.5, 0.3, 0.2]];
    case 'shieldLong':
      return [models.make('shieldLong'), USUAL];
    case 'gem':
      return [tint(models.make('gem'), palette.gem, 'solid'), USUAL];
    case 'coin':
      return [models.make('coins'), [0.8, 0.9, 1.5]];
    case 'seed':
      return [build(timber('seed')), [0.25, 0.35, 1.5]];
    case 'wall':
    case 'door':
    case 'fence':
      return [build(timber(id)), FLAT];
  }
  if (/^(trophy|catch)[A-Z]/.test(id))
    return [build(pieceLook(models, id as LookId).parts), [0.45, 0.3, 1.5]];
  if (STYLED.includes(id as PieceId) && pieceInfo(id as PieceId).kind === 'edge')
    return [build(pieceLook(models, id as PieceId).parts), FLAT];
  if (id === 'fish' || id === 'grilled') return [goods(models, id), [0.3, 1.4, 1.2]];
  if ((FISH_IDS as string[]).includes(id)) return [fishOf(id as FishId), [0.3, 1.4, 1.2]];
  if ((GOOD_IDS as string[]).includes(id)) return [goods(models, id as GoodId), USUAL];
  if ((PIECE_IDS as string[]).includes(id)) return [build(pieceLook(models, id as PieceId).parts), USUAL];
  throw new Error(`No model for picture ${id}`);
}

async function renderPictures(size: number, only = ''): Promise<Record<string, string>> {
  const models = await loadModels();
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setSize(size, size);
  document.body.append(renderer.domElement);
  const pictures: Record<string, string> = {};
  for (const id of PICTURE_IDS.filter((name) => new RegExp(only).test(name))) {
    const [object, direction] = subject(models, id);
    const sun = new DirectionalLight('#fff3dc', 2.6);
    sun.position.set(-2, 4, 3);
    const scene = new Scene().add(object, new HemisphereLight('#ffffff', '#c7a4a0', 2.3), sun);
    scene.updateMatrixWorld(true);
    const box = new Box3().setFromObject(object, true);
    const leftOut = PORTRAITS[id];
    if (leftOut) box.min.y += (box.max.y - box.min.y) * leftOut;
    // Captains stretch out their arms, which would leave little room for the face.
    if (id === 'rattle' || id === 'grumm' || id === 'skitter' || id === 'whisper') {
      box.min.x *= 0.5;
      box.max.x *= 0.5;
    }
    const center = box.getCenter(new Vector3());
    const r = (box.getSize(new Vector3()).length() / 2) * (id.startsWith('dungeon') ? 0.7 : 0.96);
    const camera = new OrthographicCamera(-r, r, r, -r, 0.01, 60);
    camera.position.copy(center).add(new Vector3(...direction).setLength(20));
    camera.lookAt(center);
    renderer.render(scene, camera);
    pictures[id] = renderer.domElement.toDataURL('image/png');
  }
  return pictures;
}

Object.assign(window, { renderPictures });
