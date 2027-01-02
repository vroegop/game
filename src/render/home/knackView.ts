import { type Group } from 'three';
import { overlay } from '../../app/overlay';
import type { GameEvents } from '../../core/gameEvents';
import type { Vec2 } from '../../core/math';
import { halfGeode } from '../craft/geodes';
import { powderKeg, FUSE_TOP } from '../craft/mining';
import { ease, frame, now, random } from '../engine/frame';
import { bake, build } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import type { SitesView } from './sitesView';

/** How high a tree is cut, where the star hangs. */
const CUT = 1.25;
/** Seconds that both halves of a stone lie on the anvil. */
const OPEN = 3.2;
/** How high the top of an anvil is. */
const ANVIL_TOP = 0.95;

/** The star that says: tap now. Also the keg that bursts in a deposit, and the stone that opens on the anvil. */
export class KnackView implements View {
  private readonly stage: Stage;
  private readonly sites: SitesView;
  private keg: { object: Group; at: Vec2; age: number; seconds: number } | null = null;
  private opened: { object: Group; dark: () => void } | null = null;

  constructor(stage: Stage, sites: SitesView) {
    this.stage = stage;
    this.sites = sites;
    stage.on('kegLit', ({ at, seconds }) => {
      const object = build(bake(powderKeg()));
      object.position.set(at.x, this.restOn(), at.z);
      object.rotation.y = Math.PI / 4;
      stage.stand(object);
      stage.pop(object);
      stage.dust({ ...at, y: 0.4 }, 6, 0.22);
      this.keg = { object, at, age: 0, seconds };
    });
    stage.on('kegBursts', ({ at }) => this.burst(at));
    stage.on('knackTapped', ({ at, isTree }) =>
      stage.sparks.burst({ ...at, y: isTree ? CUT : 1 }, [palette.goldLight, palette.white], 12, {
        speed: 4,
        up: 3,
      }),
    );
    stage.on('geodeOpened', (stone) => this.opens(stone));
  }

  update(): void {
    this.star();
    this.burn();
  }

  // ---------- The star ----------

  private star(): void {
    const { stage } = this;
    const { home } = stage.game;
    const { tree, rock, target, teaches } = home.knack;
    let at: { x: number; y: number } | null = null;
    if (target && home.playing && !home.sheetOpen && !stage.overview) {
      if (tree) at = stage.toScreen(tree.x + 0.3, CUT, tree.z + 0.3);
      else if (rock) {
        const piece = this.sites.looseAt(rock);
        if (piece) at = stage.toScreen(piece.x, piece.y + 0.25, piece.z);
      }
    }
    overlay.place('knack', at);
    if (at) overlay.get('knack')?.classList.toggle('knack--teaches', teaches);
  }

  // ---------- Powder ----------

  /** On top of the stones that are there. */
  private restOn(): number {
    const { rock } = this.stage.game.home.powder.lit ?? {};
    const piece = rock && this.sites.looseAt(rock);
    return piece ? Math.max(0.3, piece.y * 0.9) : 0.4;
  }
  private burn(): void {
    const { keg, stage } = this;
    if (!keg) return;
    keg.age += frame.delta;
    const k = Math.min(1, keg.age / keg.seconds);
    const { object, at } = keg;
    // It shakes more and more, and swells before it bursts.
    const shake = k ** 2 * 0.16;
    object.rotation.z = Math.sin(frame.time * 46) * shake;
    object.rotation.x = Math.cos(frame.time * 39) * shake;
    if (keg.age > 0.45) object.scale.setScalar(1 + k ** 4 * 0.35);
    if (now(26))
      stage.sparks.add(
        { x: at.x, y: object.position.y - stage.heightAt(at.x, at.z) + FUSE_TOP * (1 - k * 0.5), z: at.z },
        palette.fire,
        {
          velocity: [random(-1.5, 1.5), random(1.5, 3.5), random(-1.5, 1.5)],
          size: 0.15,
          life: 0.4,
        },
      );
  }
  private burst(at: Vec2): void {
    const { stage, keg } = this;
    if (keg) stage.root.remove(keg.object);
    this.keg = null;
    stage.shake(0.55);
    const middle = { ...at, y: 1 };
    stage.chips.burst(middle, palette.smoke, 26, {
      speed: 7,
      up: 5,
      size: 0.5,
      gravity: -0.6,
      life: 1.3,
      spread: 0.8,
    });
    stage.sparks.burst(middle, palette.fire, 46, { speed: 11, up: 8, life: 0.8 });
    stage.chips.burst(middle, palette.barrelWood, 18, { speed: 8, up: 8, size: 0.18 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      stage.dust({ x: at.x + Math.sin(a) * 2.2, y: 0.3, z: at.z + Math.cos(a) * 2.2 }, 4, 0.45);
    }
    const dark = stage.halo(middle, palette.furnace, 9, true);
    stage.after(0.16, dark);
  }

  // ---------- Round stones ----------

  /** Both halves fall open, and light comes out of them. */
  private opens({ at, mineral, isNew }: GameEvents['geodeOpened']): void {
    const { stage } = this;
    this.opened?.dark();
    if (this.opened) stage.root.remove(this.opened.object);
    const object = build([]);
    const halves = [-1, 1].map((side) => {
      const half = build(bake(halfGeode(mineral)));
      half.position.x = side * 0.05;
      object.add(half);
      return { half, side };
    });
    object.position.set(at.x, ANVIL_TOP, at.z);
    object.rotation.y = Math.PI / 4;
    stage.stand(object);
    const [, main, light] = palette.minerals[mineral];
    const dark = stage.halo({ ...at, y: ANVIL_TOP + 0.3 }, main, isNew ? 5 : 3, true);
    const shown = { object, dark };
    this.opened = shown;
    stage.shake(0.12);
    stage.sparks.burst({ ...at, y: ANVIL_TOP + 0.3 }, [main, light, palette.white], isNew ? 44 : 22, {
      speed: 5,
      up: 6,
    });
    stage.chips.burst({ ...at, y: ANVIL_TOP + 0.2 }, palette.rock.stone, 12, { speed: 4, up: 4, size: 0.12 });
    stage.tween(
      OPEN,
      (k) => {
        const apart = ease.back(Math.min(1, k * 7));
        const gone = Math.max(0, (k - 0.9) * 10);
        for (const { half, side } of halves) {
          half.position.x = side * 0.3 * apart;
          // From closed, with the flat sides together, to open and turned to the camera.
          half.rotation.set(0.5 * apart, 0, side * (Math.PI / 2) * (1 - apart) * -1);
          half.scale.setScalar(Math.max(0.01, 0.62 * (1 - gone)));
        }
      },
      () => {
        if (this.opened !== shown) return;
        dark();
        stage.root.remove(object);
        this.opened = null;
      },
    );
  }
}
