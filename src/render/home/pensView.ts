import { livestockInfo } from '../../core/data';
import { troughOf, whoIn, type Barn } from '../../core/home/livestock';
import { distance, lerp, type Vec2 } from '../../core/math';
import { middleOf, type Fence } from '../../core/rules/pen';
import { HINGE, NESTS, type PenLook } from '../craft/fences';
import { PEN_INK, PEN_MAP, penGrid } from '../craft/marks';
import type { Copies } from '../engine/flock';
import { frame, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import type { PiecesView } from './piecesView';

/** From this close somebody is about to go through a gate. */
const OPENS = 1.7;
/** How far a gate swings, in radians. */
const SWING = 1.75;
/** Seconds for a fence that comes up. */
const RISE = 0.34;

interface Gate {
  readonly fence: Fence;
  readonly barn: Barn;
  readonly slot: number;
  readonly look: PenLook;
  /** 0 is shut, and 1 or -1 open to one side. */
  open: number;
}
interface Stands {
  look: PenLook;
  slot: number;
  at: Vec2;
  turn: number;
  /** Seconds since it came. */
  age: number;
}

/** Fences around the animals at home, gates that open for whoever comes, nests, and the ground while a pen is changed. */
export class PensView implements View {
  private readonly stage: Stage;
  private readonly pieces: PiecesView;
  private readonly flocks = new Map<PenLook, Copies>();
  private readonly standing = new Map<string, Stands>();
  private readonly gates = new Map<string, Gate>();
  private readonly nests = new Map<Barn, { look: PenLook; slot: number }>();
  private readonly grid = penGrid();
  private known = '';
  private mapped = '';

  constructor(stage: Stage, pieces: PiecesView) {
    this.stage = stage;
    this.pieces = pieces;
    this.grid.visible = false;
    stage.root.add(this.grid);
    this.sync(true);
    stage.on('penChanged', ({ at: { x, z }, what }) => {
      stage.dust({ x, y: 0.1, z }, what === 'gate' ? 6 : 9, 0.2);
      if (what === 'added')
        stage.sparks.burst({ x, y: 0.4, z }, [palette.gold, palette.goldLight], 8, { speed: 2.4, up: 3 });
    });
  }

  update(): void {
    this.sync();
    for (const one of this.standing.values()) {
      if (one.age >= RISE) continue;
      one.age += frame.delta;
      this.raise(one);
    }
    this.swing();
    this.fillNests();
    this.mark();
  }

  // ---------- Fences ----------

  private flock(look: PenLook): Copies {
    let flock = this.flocks.get(look);
    if (!flock) {
      flock = this.pieces.things.of(look);
      this.flocks.set(look, flock);
    }
    return flock;
  }
  /** What stands now and did not before comes up from the ground. */
  private sync(opening = false): void {
    const { pens, pieces, livestock } = this.stage.game.home;
    const known = `${pieces.version},${pens.version}`;
    if (known === this.known) return;
    this.known = known;
    const wanted = new Map<string, Omit<Stands, 'slot' | 'age'>>();
    const gates = new Map<string, { fence: Fence; barn: Barn }>();
    for (const barn of livestock.barns) {
      const who = whoIn(barn);
      for (const fence of pens.fencesOf(barn)) {
        const { x, z, turn, key, isGate } = fence;
        const angle = (turn * Math.PI) / 2;
        const look: PenLook = isGate ? `${who}Gate` : `${who}Rail${kindOf(fence)}`;
        wanted.set(`${look} ${key}`, { look, at: { x, z }, turn: angle });
        if (isGate) gates.set(`${who} ${key}`, { fence, barn });
        for (const side of [-1, 1]) {
          const at = { x: x + Math.cos(angle) * side, z: z - Math.sin(angle) * side };
          wanted.set(`${who} ${Math.round(at.x)},${Math.round(at.z)}`, { look: `${who}Post`, at, turn: 0 });
        }
      }
    }
    for (const [key, { look, slot }] of this.standing)
      if (!wanted.has(key)) {
        this.flock(look).remove(slot);
        this.standing.delete(key);
      }
    for (const [key, one] of wanted) {
      if (this.standing.has(key)) continue;
      const stands = { ...one, slot: this.flock(one.look).add(0, 0, 0), age: opening ? RISE : 0 };
      this.standing.set(key, stands);
      this.raise(stands);
    }
    for (const [key, { look, slot }] of this.gates)
      if (!gates.has(key)) {
        this.flock(look).remove(slot);
        this.gates.delete(key);
      }
    for (const [key, { fence, barn }] of gates) {
      if (this.gates.has(key)) continue;
      const look: PenLook = `${whoIn(barn)}Leaf`;
      const gate = { fence, barn, look, slot: this.flock(look).add(0, 0, 0), open: 0 };
      this.gates.set(key, gate);
      this.hang(gate);
    }
  }
  private raise({ look, slot, at, turn, age }: Stands): void {
    const k = Math.min(1, age / RISE);
    const height = k + Math.sin(k * Math.PI) * 0.35;
    this.flock(look).set(slot, at.x, 0, at.z, turn, 1, Math.max(0.01, height));
  }

  // ---------- Gates ----------

  /** They open away from whoever comes. */
  private swing(): void {
    const { home } = this.stage.game;
    const { hero, livestock, catching } = home;
    const caught = [
      ...(catching.led ? [catching.led.body.position] : []),
      ...catching.pairs.flatMap(({ goes, sheep }) =>
        goes === 'no' ? [] : sheep.filter(({ gone }) => !gone).map(({ body }) => body.position),
      ),
    ];
    for (const gate of this.gates.values()) {
      const { fence } = gate;
      const near = [hero.position, ...caught, ...this.keeper(livestock.keepers.at(gate.barn))].find(
        (p) => distance(p, fence) < OPENS,
      );
      let goal = 0;
      if (near) {
        const side = (near.x - fence.x) * fence.out.x + (near.z - fence.z) * fence.out.z;
        // Once it is open it stays so until they are through.
        goal = Math.abs(gate.open) > 0.3 ? Math.sign(gate.open) : side > 0 ? 1 : -1;
      }
      if (Math.abs(goal - gate.open) < 0.002) continue;
      gate.open = lerp(gate.open, goal, smooth(goal ? 9 : 5));
      this.hang(gate);
    }
  }
  /** Who else goes in and out. */
  private keeper(keeper: string | null): readonly Vec2[] {
    const { helpers, folk } = this.stage.game.home;
    if (!keeper) return [];
    return [...helpers, ...folk.living].filter(({ id }) => id === keeper).map(({ body }) => body.position);
  }
  private hang({ fence, look, slot, open }: Gate): void {
    const angle = (fence.turn * Math.PI) / 2;
    const x = fence.x + Math.cos(angle) * HINGE;
    const z = fence.z - Math.sin(angle) * HINGE;
    this.flock(look).set(slot, x, 0, z, angle + open * SWING * (fence.out.x + fence.out.z), 1);
  }

  // ---------- Nests ----------

  /** Eggs lie beside the hen house until somebody takes them, or until they hatch. */
  private fillNests(): void {
    const { livestock } = this.stage.game.home;
    for (const [barn, { look, slot }] of this.nests)
      if (!livestock.barns.includes(barn)) {
        this.flock(look).remove(slot);
        this.nests.delete(barn);
      }
    for (const barn of livestock.barns) {
      if (livestockInfo(whoIn(barn)).gives !== 'egg') continue;
      const eggs = barn.barn.animals.reduce((sum, { ready }) => sum + ready, 0);
      const was = this.nests.get(barn);
      const look = eggs ? (`nest${Math.min(NESTS, eggs)}` as PenLook) : null;
      const isWarm = livestock.keepsEggs(barn) && barn.barn.animals.some(({ warm }) => warm > 0);
      if (was && was.look !== look) {
        this.flock(was.look).remove(was.slot);
        this.nests.delete(barn);
      }
      if (!look) continue;
      let nest = this.nests.get(barn);
      if (!nest) this.nests.set(barn, (nest = { look, slot: this.flock(look).add(0, 0, 0) }));
      const at = nestOf(barn);
      // Somebody in there wants to get out.
      const rock = isWarm && frame.time % 2.6 < 0.5 ? Math.sin(frame.time * 34) * 0.12 : 0;
      this.flock(look).set(nest.slot, at.x, 0, at.z, 0.6 + rock, 1);
    }
  }

  // ---------- Changing a pen ----------

  private mark(): void {
    const { stage, grid } = this;
    const { pens, pieces } = stage.game.home;
    const { show, time, open } = grid.material.uniforms;
    const { editing: barn } = pens;
    show!.value += ((barn ? 1 : 0) - show!.value) * smooth(9);
    grid.visible = show!.value > 0.02;
    if (!grid.visible) this.mapped = '';
    time!.value = frame.time;
    const pen = barn && pens.of(barn);
    if (!barn || !pen) return;
    const key = `${barn.key},${pens.version},${pieces.version}`;
    if (key === this.mapped) return;
    this.mapped = key;
    const data = grid.map.image.data as Uint8Array;
    data.fill(PEN_INK.none);
    const ink = (p: Vec2, value: number) => {
      const [i, j] = [p.x, p.z].map((v) => ((((v - 1) / 2) % PEN_MAP) + PEN_MAP) % PEN_MAP);
      data[j! * PEN_MAP + i!] = value;
    };
    for (const square of pen.squares) ink(middleOf(square), PEN_INK.pen);
    for (const square of pen.beside)
      ink(middleOf(square), pens.problemAt(barn, square) ? PEN_INK.taken : PEN_INK.free);
    grid.map.needsUpdate = true;
    open!.value = barn.barn.pen!.squares.length < pens.most(whoIn(barn)) ? 1 : 0;
    grid.position.set(barn.x - 1, 0.045, barn.z - 1);
    stage.drape(grid);
  }
}

/** Which of three rails lies somewhere, always the same one. */
const kindOf = ({ x, z }: Vec2) => (Math.abs(Math.round(x * 7 + z * 13)) % 3) as 0 | 1 | 2;
/** The nest lies on the other side of the front than the trough. */
function nestOf(barn: Barn): Vec2 {
  const trough = troughOf(barn);
  const angle = (barn.turn * Math.PI) / 2;
  const [x, z] = [-0.72, 0.1];
  return {
    x: trough.x + x * Math.cos(angle) + z * Math.sin(angle),
    z: trough.z - x * Math.sin(angle) + z * Math.cos(angle),
  };
}
