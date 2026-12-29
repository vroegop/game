import { type Object3D, SkinnedMesh } from 'three';
import type { CharacterId } from '../../assets/generated';
import type { FoeKind } from '../../core/data';
import type { Foe } from '../../core/wild/foe';
import { pops } from '../../app/pops';
import { warningPatch } from '../craft/marks';
import { tool, type ToolId } from '../craft/tools';
import { Figure } from '../engine/figure';
import { random } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

const LOOKS: Record<FoeKind, { character: CharacterId; weapon: ToolId; shield: boolean }> = {
  minion: { character: 'skeletonMinion', weapon: 'sabre', shield: false },
  warrior: { character: 'skeletonWarrior', weapon: 'sword', shield: true },
  boss: { character: 'skeletonWarrior', weapon: 'battleAxe', shield: true },
};
/** The fallen sink into the ground in their last moments. */
const SINKING = { seconds: 0.4, speed: 1.6 };

interface Shown {
  figure: Figure;
  patch: ReturnType<typeof warningPatch>;
}

export class FoesView implements View {
  private readonly stage: Stage;
  private readonly shown = new Map<Foe, Shown>();

  constructor(stage: Stage) {
    this.stage = stage;
    const { sparks, chips } = stage;
    stage.on('foeRises', ({ foe }) => {
      const { x, z } = foe.body.position;
      stage.dust({ x, y: 0.2, z }, 12, 0.4);
      chips.burst({ x, y: 0.3, z }, palette.earth, 14, { up: 6 });
      sparks.burst({ x, y: 0.4, z }, palette.soul, 10, { speed: 2, up: 4 });
    });
    stage.on('struck', ({ foe, damage, perfect }) => {
      const { x, z } = foe.body.position;
      const y = foe.isBoss ? 2.6 : 1.4;
      stage.shake(perfect ? 0.18 : 0.08);
      chips.burst({ x, y: y - 0.2, z }, palette.bones, perfect ? 16 : 9, { speed: 5 });
      const colors = perfect ? [palette.gold, palette.goldLight] : palette.white;
      sparks.burst({ x, y, z }, colors, perfect ? 12 : 5, { speed: 5 });
      const at = stage.toScreen(x + random(-0.3, 0.3), y + 0.9, z);
      const text = String(Math.round(damage * 10));
      if (at) pops.emit('float', { ...at, text, tone: perfect ? 'perfect' : 'damage' });
    });
    stage.on('foeFalls', ({ foe }) => {
      if (!foe.isBoss) return;
      const { x, z } = foe.body.position;
      stage.shake(0.5);
      sparks.burst({ x, y: 2, z }, palette.bossFalls, 50, { speed: 9, up: 8, life: 1.2 });
    });
    stage.on('foeStrikes', ({ foe }) => {
      if (!foe.isBoss) return;
      const { x, z } = this.shown.get(foe)?.patch.position ?? foe.body.position;
      stage.shake(0.35);
      stage.dust({ x, y: 0.2, z }, 20, 0.4);
    });
  }

  update(): void {
    const foes = this.stage.game.trip?.foes ?? [];
    for (const [foe, shown] of this.shown) {
      if (foes.includes(foe)) continue;
      this.stage.root.remove(shown.figure.object, shown.patch);
      this.free(shown);
      this.shown.delete(foe);
    }
    for (const foe of foes) {
      const { figure, patch } = this.shown.get(foe) ?? this.show(foe);
      figure.update();
      if (foe.dead) figure.object.position.y = Math.min(0, foe.remains - SINKING.seconds) * SINKING.speed;
      const { warning } = foe;
      patch.visible = warning !== null;
      if (!warning) continue;
      patch.position.set(warning.x, 0.06, warning.z);
      patch.rotation.z = warning.heading;
      patch.scale.setScalar(warning.radius);
      patch.material.uniforms.filled!.value = Math.min(1, warning.filled);
      // Past half a turn the shape is a full circle.
      patch.material.uniforms.spread!.value = warning.spread >= Math.PI ? 9 : warning.spread;
    }
  }
  dispose(): void {
    for (const shown of this.shown.values()) this.free(shown);
  }

  private show(foe: Foe): Shown {
    const { models, root } = this.stage;
    const { character, weapon, shield } = LOOKS[foe.kind];
    const figure = new Figure(models, foe.body, character);
    figure.object.scale.setScalar(foe.size);
    figure.hold('right', tool(models, weapon, 3));
    const left: Object3D | null = shield ? models.make('shieldRound', 0.8, false) : null;
    figure.hold('left', left);
    // With nine foes, a shadow for every weapon and helmet would nearly double the draw calls.
    figure.object.traverse((node) => (node.castShadow &&= node instanceof SkinnedMesh));
    const patch = warningPatch();
    root.add(figure.object, patch);
    const shown = { figure, patch };
    this.shown.set(foe, shown);
    return shown;
  }
  private free({ patch }: Shown): void {
    patch.geometry.dispose();
    patch.material.dispose();
  }
}
