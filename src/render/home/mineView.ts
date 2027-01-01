import { Group } from 'three';
import { isStone, STONE_IDS } from '../../core/data';
import { CART } from '../../core/home/deepMine';
import { LANDMARK_SPOTS } from '../../core/home/layout';
import { distance } from '../../core/math';
import { mineCart, type CartFill } from '../craft/mineCart';
import { build } from '../engine/geometry';
import { now, random } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

const { turn } = LANDMARK_SPOTS.mine;
/** Beyond this nobody sees the cart. */
const DRAWN = 60;
/** Paces that it rolls into the hill, and seconds for that. */
const ROLLS = 2.6;
const ROLL_TIME = 0.8;

/** The cart on the rails of the lost mine, as full as it is. */
export class MineView implements View {
  private readonly stage: Stage;
  private readonly holder = new Group();
  private cart: Group | null = null;
  private shown = '';
  private version = -1;
  /** In the hill, where it is emptied. */
  private isAway = false;

  constructor(stage: Stage) {
    this.stage = stage;
    this.holder.position.set(CART.x, 0, CART.z);
    this.holder.rotation.y = turn;
    this.holder.visible = false;
    stage.stand(this.holder);
    stage.on('mineTipped', ({ at }) => {
      if (!stage.sees({ ...at, y: 1 }, 2)) return;
      stage.chips.burst({ ...at, y: 1.35 }, palette.stone, 6, { speed: 1.6, up: 2, size: 0.12 });
      if (this.cart) stage.pop(this.cart);
    });
    stage.on('mineEmptied', () => this.roll());
    stage.on('mineTippedOut', () => this.roll());
    stage.on('mineDug', ({ good }) => {
      if (isStone(good)) this.shine(good, 10);
    });
    stage.on('wallBlow', ({ at }) => {
      stage.chips.burst({ x: at.x, y: 1, z: at.z }, palette.stone, 9, { speed: 3.4, up: 3.2, size: 0.17 });
      stage.shake(0.06);
    });
    stage.on('layerOpened', ({ stone }) => {
      stage.shake(0.3);
      for (let i = 0; i < 6; i++)
        stage.after(i * 0.1, () =>
          stage.dust({ x: CART.x + random(-1.4, 1.4), y: 0.6, z: CART.z + random(-1.4, 1.4) }, 8, 0.6),
        );
      stage.after(0.25, () => this.shine(stone, 40));
    });
  }

  update(): void {
    const { mine, hero } = this.stage.game.home;
    const isNear = mine.isOpen && distance(hero.position, CART) < DRAWN;
    this.holder.visible = isNear;
    if (!isNear) return;
    if (this.version !== mine.version && !this.isAway) this.load();
    const kinds = STONE_IDS.filter((id) => mine.cart[id]);
    if (!kinds.length || this.isAway || !now(1.6)) return;
    const id = kinds[Math.floor(random(0, kinds.length))]!;
    this.stage.sparks.add(
      { x: CART.x + random(-0.4, 0.4), y: random(1.3, 1.7), z: CART.z + random(-0.4, 0.4) },
      palette.stones[id],
      { velocity: [0, random(0.3, 0.6), 0], size: 0.16, life: 1.2 },
    );
  }

  private load(): void {
    const { mine } = this.stage.game.home;
    this.version = mine.version;
    const fill = (mine.load ? Math.min(3, 1 + Math.floor((mine.load / mine.holds) * 2.99)) : 0) as CartFill;
    // The rarest lie on top.
    const shines = STONE_IDS.filter((id) => mine.cart[id]).slice(-3);
    const key = [fill, ...shines].join();
    if (key === this.shown) return;
    this.shown = key;
    if (this.cart) this.holder.remove(this.cart);
    this.cart = build(mineCart(fill, shines));
    this.holder.add(this.cart);
  }
  /** Into the hill with the load, and back with what is left. */
  private roll(): void {
    const { stage } = this;
    if (this.isAway || !this.holder.visible) return;
    this.isAway = true;
    const to = (k: number) => this.cart?.position.setZ(-ROLLS * k);
    stage.tween(
      ROLL_TIME,
      (k) => to(k * k),
      () => {
        this.isAway = false;
        this.load();
        stage.tween(ROLL_TIME, (k) => to((1 - k) * (1 - k)));
      },
    );
  }
  private shine(id: keyof typeof palette.stones, n: number): void {
    if (!this.holder.visible) return;
    this.stage.sparks.burst({ x: CART.x, y: 1.5, z: CART.z }, palette.stones[id], n, { speed: 3, up: 3.6 });
  }
}
