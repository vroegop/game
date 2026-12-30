import { Mesh } from 'three';
import { HOME_YAW } from './homeCamera';
import { distance, lerp } from '../../core/math';
import { bolt, boltMaterial, rain } from '../craft/weather';
import { calm, random, shaderStorm, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** Clouds come first, and rain follows from here on. */
const RAINS_FROM = 0.3;
/** Lightning this close, 0 to 1, can be seen to strike. */
const STRIKES_FROM = 0.55;
/** Paces that lightning stays away from what the player built. */
const KEEPS_OFF = 9;
/** Of the sides of a room, from its middle. */
const WALL = 1.1;

/** Clouds, rain and lightning. The light itself follows from `overcast` and `flash` of the stage. */
export class WeatherView implements View {
  private readonly stage: Stage;
  private readonly drops = rain();
  private readonly bolt = new Mesh(bolt(1, random), boltMaterial());

  constructor(stage: Stage) {
    this.stage = stage;
    this.bolt.visible = false;
    stage.root.add(this.drops, this.bolt);
    stage.on('lightning', ({ near }) => this.strike(near));
  }

  update(): void {
    const { stage, drops } = this;
    const { surprises, playing, hero, room } = stage.game.home;
    const storm = playing ? surprises.storm : 0;
    stage.overcast += (storm - stage.overcast) * smooth(3);
    if (stage.overcast < 0.002) stage.overcast = 0;
    shaderStorm.value = stage.overcast;
    const { sky } = drops;
    const power = Math.max(0, (stage.overcast - RAINS_FROM) / (1 - RAINS_FROM));
    sky.power.value = power;
    drops.visible = power > 0.01;
    if (!drops.visible) return;
    const { x, z } = hero.position;
    const wide = lerp(32, 110, stage.overview);
    sky.middle.value.set(x, 0, z);
    sky.box.value.set(wide, wide * 0.68, wide);
    const { value: dry } = sky.room;
    dry.set(1, 1, 0, 0);
    if (!room) return;
    dry.set(Infinity, Infinity, -Infinity, -Infinity);
    for (const [u, v] of room.squares)
      dry.set(
        Math.min(dry.x, u - WALL),
        Math.min(dry.y, v - WALL),
        Math.max(dry.z, u + WALL),
        Math.max(dry.w, v + WALL),
      );
  }

  private strike(near: number): void {
    // Flashes can be unpleasant. Who asked for calm only hears the thunder.
    if (calm) return;
    const { stage } = this;
    const power = 0.3 + 0.7 * near;
    // It flickers: one bright moment, and a weaker one after it.
    stage.tween(0.75, (k) => {
      stage.flash = power * Math.max((1 - k) ** 6, k > 0.24 ? 0.55 * (1 - (k - 0.24) / 0.76) ** 3 : 0);
    });
    if (near > STRIKES_FROM) this.showBolt();
  }
  private showBolt(): void {
    const { stage, bolt: mesh } = this;
    const { hero, pieces } = stage.game.home;
    const { x, z } = hero.position;
    for (let tries = 0; tries < 8; tries++) {
      // Up on the screen, behind the hero.
      const [side, away] = [random(-4, 4), random(5, 11)];
      const [sin, cos] = [Math.sin(HOME_YAW), Math.cos(HOME_YAW)];
      const at = { x: x - sin * away + cos * side, z: z - cos * away - sin * side };
      if (pieces.list.some((p) => distance(p, at) < KEEPS_OFF)) continue;
      mesh.geometry.dispose();
      mesh.geometry = bolt(26, random);
      mesh.position.set(at.x, 0, at.z);
      mesh.rotation.y = HOME_YAW;
      mesh.visible = true;
      stage.sparks.burst({ ...at, y: 0.3 }, palette.storm.bolt, 14, { speed: 5, up: 5, life: 0.5 });
      stage.shake(0.12);
      stage.tween(
        0.32,
        (k) => (mesh.material.opacity = k > 0.35 && k < 0.5 ? 0.15 : 1 - k),
        () => (mesh.visible = false),
      );
      return;
    }
  }

  dispose(): void {
    const { stage, drops } = this;
    shaderStorm.value = 0;
    stage.overcast = stage.flash = 0;
    for (const { geometry, material } of [drops, this.bolt]) {
      geometry.dispose();
      material.dispose();
    }
  }
}
