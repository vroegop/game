import { Color, Matrix4, Mesh, MeshBasicMaterial } from 'three';
import type { Cask, Plate } from '../../core/dungeon/casks';
import { BANKS } from '../../core/dungeon/cellar';
import type { DungeonRun } from '../../core/dungeon/dungeon';
import { CASK } from '../../core/data';
import { angleDelta, clamp, distance, headingTo, lerp, type Vec2 } from '../../core/math';
import { cellarParts, type CellarThing } from '../craft/cellar';
import { trailArrows } from '../craft/marks';
import type { Assortment, FreeCopies } from '../engine/assortment';
import { Figure } from '../engine/figure';
import { ease, frame, now, random, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

interface Shown {
  cask: Cask;
  slot: number;
  /** The way that its length lies, as an angle, and how far it turned around that. */
  turn: number;
  rolled: number;
  /** How much it stands on its end, on a plate. */
  stands: number;
  /** It falls out of the dark when there is a new one, 0 to 1. */
  came: number;
}
interface ShownPlate {
  plate: Plate;
  slot: number;
  /** How deep it is pressed, 0 to 1. */
  down: number;
  dark: (() => void) | null;
}
/** How high a cask flies over the channel, and how fast a new one falls. */
const HOP = 0.75;
const FALLS = 0.55;
/** How far the arrows go that show where a cask rolls. */
const AIM = 4.5;
/** A little skeleton. */
const RATTLE = 0.66;
const how = new Matrix4();
const spin = new Matrix4();

/** Casks that roll, plates that they press down, the great ones around Grumm, and who shows what to do with them. */
export class CasksView implements View {
  private readonly stage: Stage;
  private readonly trip: DungeonRun;
  private readonly things: Assortment<CellarThing> | null;
  private readonly casks: Shown[] = [];
  private readonly plates: ShownPlate[] = [];
  private readonly channel: { x: number; z: number; r: number } | null = null;
  private readonly arrows = trailArrows();
  /** Where the cask beside the hero goes after a blow. Gold when that is the right way. */
  private readonly aim = trailArrows();
  /** A cask made of light on every empty plate, so that it shows what belongs there. */
  private readonly ghosts: { plate: Plate; mesh: Mesh }[] = [];
  private readonly asks = ghostly();
  /** The same on the plate that a blow would reach now. */
  private readonly answers = ghostly();
  private rattle: Figure | null = null;

  constructor(stage: Stage, trip: DungeonRun) {
    this.stage = stage;
    this.trip = trip;
    const { casks, plan } = trip;
    const isCellar = casks.list.length > 0;
    this.things = isCellar ? stage.assortment(onlyHere(cellarParts()), { cast: true }) : null;
    if (!this.things) return;
    const { things } = this;
    for (const cask of casks.list)
      this.casks.push({
        ...{ cask, slot: things.of('cask').add(cask.x, 0, cask.z), turn: 0, rolled: 0, stands: 0, came: 1 },
      });
    for (const plate of casks.plates) {
      things.of('plateRing').add(plate.x, 0, plate.z);
      const slot = things.of('plate').add(plate.x, 0, plate.z);
      this.plates.push({ plate, slot, down: 0, dark: null });
    }
    const wet = plan.rooms.find(({ theme }) => theme === 'channel');
    if (wet?.round) {
      this.channel = wet.round;
      // Planks point at the plate on the other side.
      const far = wet.plates!.find(({ z }) => wet.round!.z - z > BANKS.far)!;
      things.of('ramp').add(far.x, 0, wet.round.z - BANKS.near + 1.45, Math.PI / 2);
    }
    for (const { fittings } of plan.rooms)
      for (const fitting of fittings) {
        if (fitting.id !== 'tun') continue;
        const { x, z, turn } = fitting;
        things.of('tunFoot').add(x, 0, z, turn);
        const copies = things.of('tun');
        const slot = copies.add(x, 0, z, turn);
        this.tuns.push({ x, z, slot, copies });
      }
    const { uniforms } = this.arrows.material;
    uniforms.calm!.value = new Color(palette.wayOn);
    stage.lay(this.arrows);
    const { calm, hurried } = this.aim.material.uniforms;
    calm!.value = new Color(palette.ring);
    hurried!.value = new Color(palette.gold);
    stage.lay(this.aim);
    const [geometry] = cellarParts().get('cask')![0]!;
    for (const plate of casks.plates) {
      const mesh = new Mesh(geometry, this.asks);
      mesh.position.set(plate.x, CASK.radius + 0.12, plate.z);
      mesh.rotation.z = Math.PI / 2;
      mesh.visible = false;
      stage.stand(mesh);
      this.ghosts.push({ plate, mesh });
    }
    this.listen();
  }
  private readonly tuns: (Vec2 & { slot: number; copies: FreeCopies })[] = [];

  private listen(): void {
    const { stage, trip } = this;
    const { chips, sparks } = stage;
    const wood = palette.barrelWood;
    stage.on('caskRolls', ({ at }) => {
      stage.dust({ ...at, y: 0.2 }, 8, 0.3);
      stage.shake(0.1);
    });
    stage.on('caskBumps', ({ at }) => {
      stage.shake(0.12);
      stage.dust({ ...at, y: 0.5 }, 8, 0.3);
      chips.burst({ ...at, y: 0.7 }, palette.halls.cellar.stone, 6, { speed: 3, up: 3 });
    });
    stage.on('caskBroken', ({ at }) => {
      stage.shake(0.25);
      chips.burst({ ...at, y: 0.7 }, wood, 30, { speed: 6, up: 6, size: 0.24 });
      stage.dust({ ...at, y: 0.4 }, 12, 0.35);
    });
    stage.on('caskLost', ({ at }) => {
      const water = [palette.homeSea.foam, palette.hallWater];
      chips.burst({ ...at, y: 0.1 }, water, 26, { speed: 2.6, up: 7, size: 0.16 });
    });
    stage.on('plateTaken', ({ at }) => {
      stage.shake(0.16);
      stage.dust({ ...at, y: 0.1 }, 12, 0.3);
      sparks.burst({ ...at, y: 0.5 }, [palette.gold, palette.goldLight], 26, { speed: 3, up: 6 });
    });
    stage.on('puzzleSolved', ({ room }) => {
      // Light runs from the plates to the door, so everybody sees what opened it.
      const way = trip.plan.passages.find((one) => one.from === room && !one.isCracked);
      if (!way) return;
      for (const { plate } of this.plates) if (plate.room === room) this.lead(plate, way.out);
    });
    stage.on('tunBroken', ({ at }) => {
      const tun = this.tuns.find((one) => distance(one, at) < 0.1);
      if (tun) tun.copies.hide(tun.slot);
      stage.shake(0.55);
      for (const y of [0.6, 1.8, 3]) chips.burst({ ...at, y }, wood, 24, { speed: 7, up: 5, size: 0.34 });
      stage.dust({ ...at, y: 0.5 }, 26, 0.5);
      sparks.burst({ ...at, y: 1.6 }, [palette.gold, palette.goldLight], 24, { speed: 5, up: 6 });
    });
  }
  private lead(from: Vec2, to: Vec2): void {
    const { sparks } = this.stage;
    const long = distance(from, to);
    this.stage.tween(0.9, (k) => {
      const at = {
        x: lerp(from.x, to.x, k),
        y: 0.35 + Math.sin(k * Math.PI) * 0.8,
        z: lerp(from.z, to.z, k),
      };
      for (let i = 0; i < Math.min(4, long / 4); i++)
        sparks.add(at, palette.wayOn, {
          ...{ velocity: [random(-0.4, 0.4), random(0.2, 0.9), random(-0.4, 0.4)], size: 0.24, life: 0.9 },
        });
    });
  }

  update(): void {
    if (!this.things) return;
    for (const shown of this.casks) this.drawCask(shown);
    for (const shown of this.plates) this.drawPlate(shown);
    this.drawHint();
    this.drawAim();
    this.glint();
  }
  private drawAim(): void {
    const { aim, trip } = this;
    const { uniforms } = aim.material;
    const now = trip.hint ? null : trip.aim;
    uniforms.show!.value += ((now ? 1 : 0) - uniforms.show!.value) * smooth(10);
    aim.visible = uniforms.show!.value > 0.02;
    uniforms.time!.value = frame.time * 1.4;
    if (now) {
      const { cask, heading, mark } = now;
      const long = mark ? clamp(distance(cask, mark) - 0.6, 1.5, AIM) : AIM;
      const mid = CASK.radius * 0.8 + long / 2;
      aim.position.set(cask.x + Math.sin(heading) * mid, 0.07, cask.z + Math.cos(heading) * mid);
      aim.rotation.z = heading;
      aim.scale.set(1.9, long, 1);
      uniforms.scare!.value += ((mark ? 1 : 0) - uniforms.scare!.value) * smooth(14);
    }
    const beat = Math.sin(frame.time * 2.6) * 0.09;
    this.asks.opacity = 0.2 + beat;
    this.answers.opacity = 0.62 + beat;
    for (const { plate, mesh } of this.ghosts) {
      mesh.visible = !plate.cask && plate.room === trip.room;
      const isNext = now?.mark === plate;
      mesh.material = isNext ? this.answers : this.asks;
      mesh.scale.setScalar(mesh.scale.x + ((isNext ? 1.08 : 1) - mesh.scale.x) * smooth(14));
    }
  }
  /** Light of the torches on the water. */
  private glint(): void {
    const { channel, trip, stage } = this;
    if (!channel || trip.plan.rooms[trip.room]!.theme !== 'channel' || !now(10)) return;
    const across = random(BANKS.near + 0.3, BANKS.far - 0.3);
    const long = Math.sqrt(channel.r ** 2 - across ** 2) - 0.6;
    const at = { x: channel.x + random(-long, long), y: -0.68, z: channel.z - across };
    stage.sparks.add(at, palette.homeSea.foam, { velocity: [0.25, 0, 0], size: 0.09, life: 1.1 });
  }
  dispose(): void {
    this.arrows.geometry.dispose();
    this.arrows.material.dispose();
    this.aim.geometry.dispose();
    this.aim.material.dispose();
    this.asks.dispose();
    this.answers.dispose();
  }
  private drawCask(shown: Shown): void {
    const { cask } = shown;
    const { stage } = this;
    const copies = this.things!.of('cask');
    if (cask.gone) {
      shown.came = 0;
      return copies.hide(shown.slot);
    }
    if (shown.came < 1) {
      if (!shown.came) Object.assign(shown, { stands: 0, rolled: cask.rolled });
      shown.came = Math.min(1, shown.came + frame.delta / FALLS);
      if (shown.came === 1) stage.dust({ x: cask.x, y: 0.1, z: cask.z }, 10, 0.3);
    }
    const x = lerp(cask.previous.x, cask.x, frame.alpha);
    const z = lerp(cask.previous.z, cask.z, frame.alpha);
    // It rolls around its length, whichever end is first.
    const by = angleDelta(shown.turn, cask.heading);
    const isOver = Math.abs(by) > Math.PI / 2;
    const nearest = isOver ? by - Math.sign(by) * Math.PI : by;
    const went = cask.rolled - shown.rolled;
    shown.rolled = cask.rolled;
    shown.turn += nearest * (cask.speed ? 1 : smooth(went > 0 ? 9 : 0));
    this.spun.set(
      cask,
      (this.spun.get(cask) ?? 0) + ((isOver ? -went : went) * Math.cos(nearest)) / CASK.radius,
    );
    shown.stands += ((cask.plate ? 1 : 0) - shown.stands) * smooth(11);
    const stands = ease.inOut(clamp(shown.stands, 0, 1));
    const fall = 1 - shown.came;
    const y =
      CASK.radius +
      stands * 0.12 +
      fall * fall * 7 +
      this.over(x, z, cask) +
      Math.sin(stands * Math.PI) * 0.35;
    how
      .makeRotationY(shown.turn)
      .multiply(spin.makeRotationZ((stands * Math.PI) / 2))
      .multiply(spin.makeRotationX(this.spun.get(cask)! * (1 - stands)));
    copies.pose(shown.slot, x, y, z, how);
    if (cask.speed > CASK.hurts && now(22)) stage.dust({ x, y: 0.1, z }, 1, 0.24);
  }
  private readonly spun = new Map<Cask, number>();
  /** It flies over the channel, or it does not. */
  private over(x: number, z: number, cask: Cask): number {
    const { channel } = this;
    if (!channel || Math.hypot(x - channel.x, z - channel.z) > channel.r) return 0;
    const k = (channel.z - z - BANKS.near) / (BANKS.far - BANKS.near);
    if (k <= 0 || k >= 1) return 0;
    const flies = clamp(cask.speed / CASK.hurts, 0, 1);
    return Math.sin(k * Math.PI) * (HOP * flies - 1.3 * (1 - flies));
  }
  private drawPlate(shown: ShownPlate): void {
    const { plate } = shown;
    const { stage } = this;
    const goal = plate.cask ? 1 : 0;
    if (goal && !shown.dark)
      shown.dark = stage.halo({ x: plate.x, y: 0.3, z: plate.z }, palette.wayOn, 3.6, true);
    if (shown.down !== goal) {
      shown.down += (goal - shown.down) * smooth(10);
      if (Math.abs(goal - shown.down) < 0.01) shown.down = goal;
      this.things!.of('plate').set(shown.slot, plate.x, -0.1 * shown.down, plate.z);
    }
    // An empty one asks for something, as long as somebody is there.
    if (goal || plate.room !== this.trip.room || !now(5)) return;
    const a = random(0, Math.PI * 2);
    const at = { x: plate.x + Math.cos(a) * 0.95, y: 0.15, z: plate.z + Math.sin(a) * 0.95 };
    stage.sparks.add(at, palette.wayOn, { velocity: [0, random(0.5, 1), 0], size: 0.13, life: 1.1 });
  }
  /** Rattle stands behind the cask and waves, and arrows on the floor go where it has to go. */
  private drawHint(): void {
    const { stage, trip, arrows } = this;
    const { hint, guide } = trip;
    const { uniforms } = arrows.material;
    const goal = hint ? 1 : 0;
    uniforms.show!.value += (goal - uniforms.show!.value) * smooth(4);
    arrows.visible = uniforms.show!.value > 0.02;
    uniforms.time!.value = frame.time * 1.4;
    if (hint) {
      const { from, to } = hint;
      const long = Math.max(1, distance(from, to) - 1);
      arrows.position.set((from.x + to.x) / 2, 0.07, (from.z + to.z) / 2);
      arrows.rotation.z = headingTo(from, to);
      arrows.scale.set(1.5, long, 1);
    }
    if (guide.hidden) {
      if (this.rattle) this.rattle.object.visible = false;
      return;
    }
    if (!this.rattle) {
      this.rattle = new Figure(stage.models, guide, 'skeletonMinion');
      this.rattle.object.scale.setScalar(RATTLE);
      stage.stand(this.rattle.object);
    }
    this.rattle.object.visible = true;
    this.rattle.update();
  }
}
const ghostly = () =>
  new MeshBasicMaterial({ color: palette.wayOn, transparent: true, opacity: 0, depthWrite: false });
/** What this view draws. The walls are somebody else's. */
const MINE: readonly CellarThing[] = ['cask', 'tun', 'tunFoot', 'plate', 'plateRing', 'ramp'];
const onlyHere = (parts: ReturnType<typeof cellarParts>) =>
  new Map([...parts].filter(([id]) => MINE.includes(id)));
