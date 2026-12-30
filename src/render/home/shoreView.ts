import type { Group } from 'three';
import { CHEST, CRATES, HULL, place } from '../../core/home/surprises';
import type { Vec2 } from '../../core/math';
import { LID_OPEN, trunk, wreckage } from '../craft/shore';
import type { Flock } from '../engine/flock';
import { ease, now, random } from '../engine/frame';
import { build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

const CRATE_SIZE = 0.95;
const TRUNK_SIZE = 0.72;
/** How each crate stands in the sand. */
const CRATE_TURNS = [0.5, -0.7, 1.9];

/** What a storm left on the beach: a wreck, crates to break and sometimes a chest. */
export class ShoreView implements View {
  private readonly stage: Stage;
  private readonly hull: Group;
  private readonly crates: Flock;
  private readonly slots: number[];
  private readonly chest: ReturnType<typeof trunk>;
  private version = -1;
  private darken: (() => void) | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    this.hull = build(wreckage());
    this.chest = trunk(stage.models, TRUNK_SIZE);
    this.crates = stage.flock(stage.models.parts('crate'), { room: CRATES.length });
    this.slots = CRATES.map(() => this.crates.add(0, 0, 0));
    stage.root.add(this.hull, this.chest.body);

    stage.on('crateHit', ({ at, index, breaks }) => {
      const { chips } = stage;
      chips.burst({ ...at, y: 0.5 }, palette.chips, breaks ? 26 : 9, { speed: breaks ? 5 : 3, up: 5 });
      if (breaks) {
        stage.dust({ ...at, y: 0.3 }, 10, 0.3);
        stage.shake(0.12);
        this.crates.hide(this.slots[index]!);
      } else stage.tween(0.3, (k) => this.putCrate(index, Math.sin(k * 22) * 0.12 * (1 - k)));
    });
    stage.on('gemsWashed', ({ at, n }) =>
      stage.sparks.burst({ ...at, y: 0.7 }, [palette.gem, palette.gemLight], 10 + n * 4, { up: 6 }),
    );
    stage.on('chestOpened', ({ at }) => {
      this.darken?.();
      this.darken = null;
      openChest(stage, this.chest, at);
    });
  }

  update(): void {
    const { stage } = this;
    const { surprises } = stage.game.home;
    if (surprises.version !== this.version) {
      this.version = surprises.version;
      this.lay();
    }
    const { wreck } = surprises;
    if (wreck?.chest !== 'closed' || !now(2.2)) return;
    const { x, z } = place(wreck, CHEST);
    stage.sparks.add(
      { x: x + random(-0.8, 0.8), y: random(0.3, 1.3), z: z + random(-0.6, 0.6) },
      palette.gold,
      {
        size: 0.32,
        life: 0.9,
        velocity: [0, 0.5, 0],
      },
    );
  }

  private lay(): void {
    const { stage, hull, chest, crates, slots } = this;
    const { wreck } = stage.game.home.surprises;
    hull.visible = wreck !== null;
    chest.body.visible = wreck !== null && wreck.chest !== 'none';
    this.darken?.();
    this.darken = null;
    CRATES.forEach((_, i) => {
      if (wreck?.crates.includes(i)) this.putCrate(i, 0);
      else crates.hide(slots[i]!);
    });
    if (!wreck) return;
    const at = place(wreck, HULL);
    hull.position.set(at.x, 0, at.z);
    hull.rotation.y = wreck.turn;
    if (wreck.chest === 'none') return;
    const spot = place(wreck, CHEST);
    chest.body.position.set(spot.x, -0.06, spot.z);
    chest.body.rotation.set(0.05, wreck.turn + Math.PI + 0.25, -0.06, 'YXZ');
    if (wreck.chest === 'open') chest.lid.rotation.x = LID_OPEN;
    else {
      chest.lid.rotation.x = 0;
      this.darken = stage.halo({ ...spot, y: 0.7 }, palette.gold, 3.4, true);
    }
  }
  private putCrate(i: number, shake: number): void {
    const { wreck } = this.stage.game.home.surprises;
    if (!wreck?.crates.includes(i)) return;
    const { x, z } = place(wreck, CRATES[i]!);
    this.crates.set(this.slots[i]!, x + shake, -0.05, z, wreck.turn + CRATE_TURNS[i]! + shake, CRATE_SIZE);
  }
}

/** The lid flies open, and light and gems come out. */
export function openChest(stage: Stage, { body, lid }: ReturnType<typeof trunk>, at: Vec2): void {
  const { x: size } = body.scale;
  stage.tween(0.55, (k) => {
    lid.rotation.x = LID_OPEN * ease.back(k);
    const squash = 1 + Math.sin(k * Math.PI) * 0.12;
    body.scale.set(size * (2 - squash), size * squash, size * (2 - squash));
  });
  const from = { x: at.x, y: 0.7, z: at.z };
  stage.after(0.12, () => {
    stage.sparks.burst(from, [palette.gold, palette.goldLight, palette.gem, palette.gemLight], 40, {
      speed: 3.6,
      up: 9,
      life: 1.1,
      gravity: 9,
    });
    stage.shake(0.1);
  });
  const darken = stage.halo(from, palette.gold, 6, true);
  stage.after(2.4, darken);
}
