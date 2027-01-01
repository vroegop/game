import {
  BufferGeometry,
  Color,
  Group,
  type Material,
  Mesh,
  type MeshLambertMaterial,
  type Vector2,
  type Vector3,
} from 'three';
import { HELPER, pieceInfo, type PieceId } from '../../core/data';
import { angleDelta } from '../../core/math';
import { buildingGrid, disc, FOOTING_INK, FOOTING_SIZE, reachField } from '../craft/marks';
import { patchBeside, type Patch } from '../craft/field';
import { lookOf, pieceLook, standLook, statueLook } from '../craft/pieces';
import { frame, smooth } from '../engine/frame';
import { build, isSolidMesh } from '../engine/geometry';
import { copyMaterial } from '../engine/models';
import { paint } from '../engine/paint';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { plannedPatch } from './fieldsView';

/** Milliseconds for the building map in one frame, so that dragging stays smooth on a slow phone. */
const SURVEY_TIME = 2;
const KINDS = { floor: 0, thing: 0, edge: 1, plan: 1, seed: 2, hung: 1 };

/** Green where a piece fits, red where it does not, and pale for what is only planned. */
const TONES = {
  fits: { glow: palette.fitsGlow, strength: 0.5, opacity: 0.82 },
  blocked: { glow: palette.blockedGlow, strength: 0.75, opacity: 0.82 },
  planned: { glow: palette.ring, strength: 0.35, opacity: 0.4 },
};
const ghosts = new Map<string, Material>();
/** The see-through version of a material. */
export function ghostly(source: Material, tone: keyof typeof TONES): Material {
  const key = `${source.uuid}${tone}`;
  let ghost = ghosts.get(key) as MeshLambertMaterial | undefined;
  if (!ghost) {
    const { glow, strength, opacity } = TONES[tone];
    ghost = copyMaterial(source as MeshLambertMaterial);
    ghost.transparent = true;
    ghost.opacity = opacity;
    ghost.emissive = new Color(glow);
    ghost.emissiveIntensity = strength;
    ghosts.set(key, ghost);
  }
  return ghost;
}

/** The piece in build mode that follows the finger, with the grid around it. */
export class GhostView implements View {
  /** Where the ghost is on the way to its spot. The camera follows this. */
  readonly at = { x: 0, z: 0 };
  private readonly stage: Stage;
  private readonly object = new Group();
  private readonly grid = buildingGrid();
  private readonly spot = disc(palette.ring, 0.35, 1.25);
  private readonly reach = reachField(HELPER.reach);
  private shown: PieceId | null = null;
  private fits: boolean | null = null;
  /** The patch in hand, when that is what the player builds, and what it was joined to. */
  private earth: Mesh | null = null;
  private joined: string | null = null;

  /** What the building map was made for, and how many points still have to be looked up. */
  private surveyed = '';
  private toSurvey = 0;
  /** What was found out before, also in places that the piece has left. */
  private readonly known = new Map<number, number>();
  private knownFor = '';

  constructor(stage: Stage) {
    this.stage = stage;
    this.grid.visible = this.object.visible = this.spot.visible = false;
    stage.stand(this.object);
    stage.lay(this.spot);
    stage.root.add(this.grid, this.reach);
  }

  update(): void {
    const { builder } = this.stage.game.home;
    const { show, middle } = this.grid.material.uniforms;
    show!.value += ((builder.active ? 1 : 0) - show!.value) * smooth(8);
    this.grid.visible = show!.value > 0.02;
    this.object.visible = this.spot.visible = builder.active;
    this.showReach();
    if (!builder.active) {
      this.shown = null;
      return;
    }
    this.dress(builder.id, !builder.problem);
    this.join();
    const { spot } = builder;
    const { position, rotation } = this.object;
    const k = smooth(20);
    position.x += (spot.x - position.x) * k;
    position.z += (spot.z - position.z) * k;
    // Earth stays down, so the player sees how it joins the field.
    const [lifted, sways] = this.earth ? [0.02, 0] : [builder.kind === 'hung' ? 0.06 : 0.14, 0.05];
    position.y += (lifted + Math.sin(frame.time * 4) * sways - position.y) * k;
    rotation.y += angleDelta(rotation.y, (spot.turn * Math.PI) / 2) * k;
    this.at.x = position.x;
    this.at.z = position.z;
    (middle!.value as Vector2).set(position.x, position.z);
    this.grid.position.set(Math.round(position.x / 2) * 2, 0.035, Math.round(position.z / 2) * 2);
    this.stage.drape(this.grid);
    this.spot.position.set(position.x, 0.04, position.z);
    this.survey();
  }

  /** Finds out where the piece can go in the ground around it, closest rows first. */
  private survey(): void {
    const { home } = this.stage.game;
    const { builder, plants, pieces } = home;
    const { footing, material } = this.grid;
    const { camp, kind } = material.uniforms;
    const [x, z] = [Math.round(this.at.x / 2) * 2, Math.round(this.at.z / 2) * 2];
    const { id, moving } = builder;
    const ground = [
      id,
      moving?.key,
      plants.version,
      pieces.version,
      home.gate.open,
      home.strangers.version,
    ].join();
    if (ground !== this.knownFor) {
      this.knownFor = ground;
      this.known.clear();
    }
    const key = `${ground},${x},${z}`;
    if (key !== this.surveyed) {
      this.surveyed = key;
      this.toSurvey = FOOTING_SIZE ** 2;
      kind!.value = KINDS[builder.kind];
      const { x: fireX, z: fireZ, radius } = home.camps.nearest(builder.spot);
      const bounded = builder.kind !== 'seed' && id !== 'campfire';
      (camp!.value as Vector3).set(fireX, fireZ, bounded ? radius : -1);
    }
    if (!this.toSurvey) return;
    const data = footing.image.data as Uint8Array;
    const wrap = (v: number) => ((v % FOOTING_SIZE) + FOOTING_SIZE) % FOOTING_SIZE;
    const until = performance.now() + SURVEY_TIME;
    for (; this.toSurvey && (this.toSurvey % 8 || performance.now() < until); this.toSurvey--) {
      const i = FOOTING_SIZE ** 2 - this.toSurvey;
      // Rows go 0, 1, -1, 2, -2 and so on from the piece.
      const row = Math.floor(i / FOOTING_SIZE);
      const px = x + (i % FOOTING_SIZE) - FOOTING_SIZE / 2;
      const pz = z + (row % 2 ? (row + 1) / 2 : -row / 2);
      const place = (px + 1024) * 2048 + pz + 1024;
      let ink = this.known.get(place);
      if (ink === undefined) {
        ink = FOOTING_INK[builder.footing(px, pz)];
        this.known.set(place, ink);
      }
      data[wrap(pz) * FOOTING_SIZE + wrap(px)] = ink;
    }
    footing.needsUpdate = true;
  }

  /** Where a helper with this bed would gather. */
  private showReach(): void {
    const { builder } = this.stage.game.home;
    const bed = builder.active ? builder.helperBed : null;
    const { show, turn, color } = this.reach.material.uniforms;
    show!.value += ((bed ? 1 : 0) - show!.value) * smooth(8);
    turn!.value = frame.time * 0.25;
    this.reach.visible = show!.value > 0.02;
    if (!bed) return;
    (color!.value as Color).set(bed.trees ? palette.fits : palette.blocked);
    this.reach.position.set(builder.spot.x, 0.05, builder.spot.z);
    this.stage.drape(this.reach);
  }
  /** A patch of earth opens up to the patches beside it. */
  private join(): void {
    const { earth } = this;
    if (!earth) return;
    const { home } = this.stage.game;
    const { spot, moving } = home.builder;
    const planned = plannedPatch(home);
    const key = planned ? `${spot.key} ${moving?.key} ${home.pieces.version}` : '';
    if (key === this.joined) return;
    this.joined = key;
    const alone: Patch = { x: 0, z: 0, earth: 'dry', rise: 1 };
    const { patch, others } = planned ?? { patch: alone, others: [] };
    earth.geometry.dispose();
    earth.geometry = patchBeside(patch, others).translate(-patch.x, 0, -patch.z);
  }
  private dress(id: PieceId, fits: boolean): void {
    if (id === this.shown && fits === this.fits) return;
    const { spot } = this.stage.game.home.builder;
    if (!this.shown) this.object.position.set(spot.x, 0.7, spot.z);
    if (id !== this.shown) this.object.rotation.y = (spot.turn * Math.PI) / 2;
    this.shown = id;
    this.fits = fits;
    const { wonFrom } = pieceInfo(id);
    const rank = wonFrom ? this.stage.game.player.hunts.rankOf(wonFrom) : 0;
    const look =
      id === 'armorstand'
        ? standLook(this.stage.game.home.builder.suit)
        : id === 'statue'
          ? statueLook(this.stage.game.player.book.stage)
          : lookOf(id, rank);
    const { parts, size } = pieceLook(this.stage.models, look);
    const model = build(parts);
    model.scale.setScalar(size);
    model.traverse((node) => {
      if (isSolidMesh(node)) node.material = ghostly(node.material, fits ? 'fits' : 'blocked');
    });
    this.object.clear();
    this.object.add(model);
    this.earth = null;
    if (id === 'field') {
      // A shape of its own, because the model belongs to every other field.
      const earth = new Mesh(new BufferGeometry(), ghostly(paint, fits ? 'fits' : 'blocked'));
      this.object.clear();
      this.object.add(earth);
      this.earth = earth;
      this.joined = null;
    }
    this.spot.scale.setScalar(id === 'house' ? 2.4 : 1);
    this.spot.material.color.set(fits ? palette.fits : palette.blocked);
  }
}
