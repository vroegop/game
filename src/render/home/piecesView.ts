import type { Mesh, MeshLambertMaterial } from 'three';
import { PIECE_IDS, pieceInfo, SMELT, type PieceId } from '../../core/data';
import type { Piece } from '../../core/home/pieces';
import { clamp, distance, type Vec2 } from '../../core/math';
import { inRoom, type Room } from '../../core/rules/grid';
import { overlay } from '../../app/overlay';
import { pops } from '../../app/pops';
import { pieceLook } from '../craft/pieces';
import { roof } from '../craft/roof';
import { frame, now, random, smooth } from '../engine/frame';
import type { Assortment } from '../engine/assortment';
import type { Copies } from '../engine/flock';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

interface Copy {
  slot: number;
  /** Where it was drawn last. A moved piece is drawn again. */
  key: string;
  /** 1 is full height. Walls sink when the hero is behind them. */
  height: number;
  drop: number;
  squash: number;
  /** Takes away the light that belongs to it. */
  dark: (() => void) | null;
}
interface Roof {
  room: Room;
  mesh: Mesh;
  material: MeshLambertMaterial;
  /** 1 is solid, 0 is gone. */
  seen: number;
}
const THINGS = PIECE_IDS.filter((id) => pieceInfo(id).kind === 'thing');
const LOW_WALL = 0.28;
export const FLOOR_THICKNESS = 0.13;

/** What the player built, with a roof on every closed room. */
export class PiecesView implements View {
  private readonly stage: Stage;
  private readonly copies = new Map<Piece, Copy>();
  private readonly flocks = new Map<PieceId, Copies>();
  /** Things to stand in a house: many kinds with a few of each. */
  private readonly things: Assortment<PieceId>;
  private readonly roofs = new Map<string, Roof>();
  private readonly lowWalls = new Set<string>();
  private version = -1;

  constructor(stage: Stage) {
    this.stage = stage;
    this.things = stage.assortment(
      new Map(THINGS.map((id) => [id, pieceLook(stage.models, id).parts] as const)),
    );
    this.sync();
    stage.on('built', ({ piece }) => this.drop(piece));
    stage.on('pieceMoved', ({ piece }) => this.drop(piece));
    stage.on('pieceTaken', ({ piece: { x, z } }) => stage.dust({ x, y: 0.3, z }, 10));
    stage.on('storageGrown', () => {
      const { pieces, hero } = stage.game.home;
      const chest = pieces.nearest('chest', hero.position);
      if (!chest) return;
      this.wobble(chest, 0.4, (k) => 1 + 0.25 * Math.sin(k * Math.PI));
      stage.sparks.burst({ x: chest.x, y: 1.2, z: chest.z }, [palette.gold, palette.goldLight], 20);
    });
    stage.on('roomClosed', ({ room }) => {
      const [x, z] = room.squares[0]!;
      stage.sparks.burst({ x, y: 3, z }, [palette.gold, palette.goldLight], 26, { speed: 6, up: 5 });
    });
    stage.on('barsDone', ({ furnace: { x, z } }) =>
      stage.sparks.burst({ x, y: 1.2, z }, palette.furnaceSparks, 14, { speed: 3, up: 5 }),
    );
    stage.on('barStored', ({ furnace: { x, z }, bar }) => {
      const at = stage.toScreen(x, 1.4, z);
      if (at) pops.emit('fly', { ...at, picture: bar });
    });
    stage.on('gemsSpent', ({ at }) =>
      stage.sparks.burst({ x: at.x, y: 1.4, z: at.z }, [palette.gem, palette.gemLight], 20),
    );
    stage.on('forgeBlow', ({ at }) => {
      stage.shake(0.08);
      stage.sparks.burst({ x: at.x, y: 1, z: at.z }, palette.forge, 18, { speed: 5, up: 5 });
    });
  }

  update(): void {
    const { home } = this.stage.game;
    if (home.pieces.version !== this.version) this.sync();
    const { moving } = home.builder;
    this.updateRoofs(home.hero.position, home.builder.active);
    for (const [piece, copy] of this.copies) {
      if (piece === moving) {
        this.flock(piece.id).hide(copy.slot);
        copy.key = '';
        continue;
      }
      if (piece.furnace) this.runFurnace(piece, copy);
      this.lowerWall(piece, copy);
      if (copy.key !== piece.key) this.place(piece, copy);
    }
  }
  dispose(): void {
    for (const { mesh, material } of this.roofs.values()) {
      mesh.geometry.dispose();
      material.dispose();
    }
  }

  /** The lamp that is nearest to a place, for the one real light. */
  lampNear(from: Vec2): Vec2 | null {
    let best: Piece | null = null;
    for (const piece of this.copies.keys())
      if (piece.id === 'light' && distance(piece, from) < (best ? distance(best, from) : 9)) best = piece;
    return best && lanternOf(best);
  }

  // ---------- Keeping up with the simulation ----------

  private flock(id: PieceId): Copies {
    let flock = this.flocks.get(id);
    if (!flock) {
      flock = THINGS.includes(id)
        ? this.things.of(id)
        : this.stage.flock(pieceLook(this.stage.models, id).parts);
      this.flocks.set(id, flock);
    }
    return flock;
  }
  private sync(): void {
    const { pieces } = this.stage.game.home;
    const opening = this.version < 0;
    this.version = pieces.version;
    const standing = new Set(pieces.list);
    for (const [piece, copy] of this.copies) {
      // Everything is placed again, because a floor may have come or gone under it.
      copy.key = '';
      if (standing.has(piece)) continue;
      this.flock(piece.id).remove(copy.slot);
      copy.dark?.();
      this.copies.delete(piece);
    }
    for (const piece of pieces.list) {
      if (this.copies.has(piece)) continue;
      const slot = this.flock(piece.id).add(0, 0, 0);
      this.copies.set(piece, { slot, key: '', height: 1, drop: 0, squash: 1, dark: null });
    }
    const rooms = new Set(pieces.rooms.map((r) => r.key));
    for (const [key, { mesh, material }] of this.roofs) {
      if (rooms.has(key)) continue;
      this.stage.root.remove(mesh);
      mesh.geometry.dispose();
      material.dispose();
      this.roofs.delete(key);
    }
    for (const room of pieces.rooms) if (!this.roofs.has(room.key)) this.addRoof(room, opening);
  }
  private place(piece: Piece, copy: Copy): void {
    const { stage } = this;
    const { size } = pieceLook(stage.models, piece.id);
    const onFloor =
      pieceInfo(piece.id).kind === 'thing' && stage.game.home.pieces.at(`f${piece.x},${piece.z}`);
    const y = (onFloor ? FLOOR_THICKNESS : 0) + copy.drop;
    const turn = (piece.turn * Math.PI) / 2;
    const height = size * copy.height * copy.squash;
    this.flock(piece.id).set(copy.slot, piece.x, y, piece.z, turn, size, height);
    if (copy.key === piece.key) return;
    copy.key = piece.key;
    if (piece.id !== 'light') return;
    copy.dark?.();
    const { x, z } = lanternOf(piece);
    copy.dark = stage.halo({ x, y: 1.85, z }, palette.lamp, 4.6);
  }

  // ---------- Movement ----------

  /** Falls into place and bounces a little. */
  private drop(piece: Piece): void {
    this.sync();
    this.wobble(piece, 0.42, (k, copy) => {
      copy.drop = k < 0.45 ? 2.2 * (1 - (k / 0.45) ** 2) : 0;
      return k > 0.45 ? 1 - Math.sin(((k - 0.45) / 0.55) * Math.PI * 2) * (1 - k) * 0.35 : 1;
    });
    this.stage.after(0.17, () => {
      this.stage.shake(0.07);
      this.stage.dust({ x: piece.x, y: 0.2, z: piece.z }, 10, 0.22);
    });
  }
  private wobble(piece: Piece, length: number, squash: (k: number, copy: Copy) => number): void {
    this.stage.tween(length, (k) => {
      const copy = this.copies.get(piece);
      if (!copy) return;
      copy.squash = squash(k, copy);
      this.place(piece, copy);
    });
  }
  private lowerWall(piece: Piece, copy: Copy): void {
    if (pieceInfo(piece.id).kind !== 'edge') return;
    const goal = this.lowWalls.has(piece.key) ? LOW_WALL : 1;
    if (copy.height === goal) return;
    copy.height += (goal - copy.height) * smooth(9);
    if (Math.abs(copy.height - goal) < 0.004) copy.height = goal;
    this.place(piece, copy);
  }

  private runFurnace(piece: Piece, copy: Copy): void {
    const { stage } = this;
    const { queue, left } = piece.furnace!;
    const { x, z } = piece;
    const burning = queue.length > 0;
    if (burning !== (copy.dark !== null)) {
      copy.dark?.();
      copy.dark = burning ? stage.halo({ x: x + 0.3, y: 0.8, z: z + 0.3 }, palette.furnace, 4, true) : null;
    }
    const sign = `furnace-${piece.key}`;
    overlay.place(sign, stage.toScreen(x, 3.3, z));
    const first = queue[0];
    if (!first) return;
    const part = 1 - left / SMELT[first].time;
    overlay.get(sign)?.style.setProperty('--part', part.toFixed(3));
    copy.squash = 1 + Math.sin(frame.time * 11) * 0.012;
    this.place(piece, copy);
    if (now(9))
      stage.chips.burst({ x, y: 2.7, z }, palette.smoke, 1, {
        speed: 0.5,
        up: 2.2,
        size: 0.24,
        gravity: -1,
        life: 1.2,
      });
    if (now(10))
      stage.sparks.add({ x, y: 2.7, z }, palette.fire, {
        velocity: [random(-0.5, 0.5), random(1, 2.4), random(-0.5, 0.5)],
        size: 0.16,
        life: 0.9,
      });
  }

  // ---------- Roofs ----------

  private addRoof(room: Room, standing: boolean): void {
    const mesh = roof(room.squares);
    this.roofs.set(room.key, { room, mesh, material: mesh.material, seen: standing ? 1 : 0 });
    this.stage.root.add(mesh);
    if (standing) return;
    this.stage.tween(0.7, (k) => (mesh.position.y = 5 * (1 - k) ** 3));
  }
  /** Roofs lift and the near walls sink when the hero is inside, and roofs vanish while building. */
  private updateRoofs(hero: Vec2, building: boolean): void {
    this.lowWalls.clear();
    for (const r of this.roofs.values()) {
      const inside = inRoom(r.room, hero);
      const goal = building || inside ? 0 : hidesBehind(r.room, hero) ? 0.3 : 1;
      r.seen += (goal - r.seen) * smooth(9);
      r.material.opacity = clamp(r.seen, 0, 1);
      r.material.depthWrite = r.seen > 0.9;
      r.mesh.visible = r.seen > 0.02;
      r.mesh.castShadow = r.seen > 0.5;
      if (!inside) continue;
      for (const [x, z] of r.room.squares) {
        this.lowWalls.add(`e${x + 1},${z}`);
        this.lowWalls.add(`e${x},${z + 1}`);
      }
    }
  }
}

/** The lamp hangs beside its post. */
function lanternOf({ x, z, turn }: Piece): Vec2 {
  const angle = (turn * Math.PI) / 2;
  return { x: x + Math.sin(angle) * 0.62, z: z + Math.cos(angle) * 0.62 };
}
/** Whether a house stands between the camera and the hero. */
const hidesBehind = (room: Room, hero: Vec2) =>
  room.squares.some(([x, z]) => {
    const dx = x - hero.x;
    const dz = z - hero.z;
    const inFront = (dx + dz) * Math.SQRT1_2;
    return inFront > 0.4 && inFront < 5 && Math.abs(dx - dz) * Math.SQRT1_2 < 2;
  });
