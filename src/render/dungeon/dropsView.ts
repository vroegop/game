import { ConeGeometry, Group } from 'three';
import { PART_IDS, type PartId } from '../../core/data';
import { block, shapes, smooth } from '../craft/block';
import { goods } from '../craft/goods';
import type { Flock } from '../engine/flock';
import { frame, now, random } from '../engine/frame';
import { bake, type Part } from '../engine/geometry';
import { tint } from '../engine/models';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

type What = 'gem' | 'coin' | 'heart' | PartId;
const GLOW: Record<PartId, string> = {
  ember: palette.captains.grumm.glow,
  cog: palette.gold,
  glass: palette.captains.whisper.glow,
};
/** Rare parts are drawn larger, so they stand out between the gems. */
const SIZE: Record<What, number> = { gem: 0.72, coin: 1.15, heart: 1, ember: 1.15, cog: 1.15, glass: 1.15 };

const isPart = (what: What): what is PartId => what in GLOW;
function heart(): readonly Part[] {
  const g = new Group();
  const [color, light] = palette.hearts;
  for (const side of [-1, 1]) {
    const at = [side * 0.15, 0.1, 0] as const;
    block(g, shapes.ball, { color: side < 0 ? light : color, at, size: [0.19, 0.18, 0.13] });
  }
  block(g, tip, { color, at: [0, -0.13, 0], size: [0.31, 0.4, 0.13], turn: [Math.PI, 0, 0] });
  return bake(g);
}
const tip = smooth(new ConeGeometry(1, 1, 8));

/** What foes dropped, on the ground and on its way to the hero. One draw call for every kind. */
export class DropsView implements View {
  private readonly stage: Stage;
  private readonly flocks: ReadonlyMap<What, { flock: Flock; slots: number }>;

  constructor(stage: Stage) {
    this.stage = stage;
    const gem = stage.flock(bake(tint(stage.models.make('gem'), palette.gem, 'solid')));
    // On its edge, so that it shines as it turns.
    const standing = stage.models.make('hallCoin');
    standing.rotation.x = Math.PI / 2;
    this.flocks = new Map<What, { flock: Flock; slots: number }>([
      ['gem', { flock: gem, slots: 0 }],
      ['coin', { flock: stage.flock(bake(standing)), slots: 0 }],
      ['heart', { flock: stage.flock(heart()), slots: 0 }],
      ...PART_IDS.map((id) => [id, { flock: stage.flock(bake(goods(stage.models, id))), slots: 0 }] as const),
    ]);
    stage.on('trophyWon', () => {
      const { x, z } = stage.game.trip?.hero.position ?? { x: 0, z: 0 };
      stage.sparks.burst({ x, y: 2.4, z }, [palette.gold, palette.goldLight], 36, { speed: 5, up: 7 });
    });
  }
  update(): void {
    const drops = this.stage.game.trip?.drops ?? [];
    for (const [what, kind] of this.flocks) {
      let n = 0;
      for (const drop of drops) {
        if (drop.what !== what) continue;
        while (kind.slots <= n) kind.slots = kind.flock.add(0, 0, 0) + 1;
        const float = drop.y <= 0.75 ? Math.sin(frame.time * 3) * 0.06 : 0;
        kind.flock.set(n++, drop.x, drop.y + float, drop.z, drop.age * 3, SIZE[what]);
        if (isPart(what) && now(7)) {
          const at = { x: drop.x + random(-0.3, 0.3), y: drop.y, z: drop.z + random(-0.3, 0.3) };
          this.stage.sparks.add(at, GLOW[what], { velocity: [0, 1.4, 0], size: 0.13, life: 0.8 });
        }
      }
      for (; n < kind.slots; n++) kind.flock.hide(n);
    }
  }
}
