import { Group } from 'three';
import { GATE } from '../../core/data';
import { delivered } from '../../core/home/home';
import { distance } from '../../core/math';
import { arch, portal } from '../craft/gate';
import { ease, now, random } from '../engine/frame';
import { bake, build, isSolidMesh } from '../engine/geometry';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

const OPEN = 1.2;

/** The part of the stones that lies in place when all material is there. A helper lifts the others. */
const BY_MATERIAL = 0.4;

/** The ruin that becomes a gate, stone by stone: some with the material, and the others while a helper builds. */
export class GateView implements View {
  private readonly stage: Stage;
  private readonly gate = new Group();
  private readonly arch = arch(false);
  /** All stones as one mesh, for as long as none of them moves. */
  private still: Group | null = null;
  private moving = 0;
  private readonly portal = portal(palette.portalHome, OPEN);
  private placed = 0;

  constructor(stage: Stage) {
    this.stage = stage;
    const { object, loose } = this.arch;
    this.gate.position.set(GATE.x, 0, GATE.z);
    this.gate.rotation.y = Math.PI / 4;
    this.gate.add(object, this.portal);
    stage.root.add(this.gate);
    const { gate } = stage.game.home;
    this.placed = this.stonesNow;
    for (const stone of loose.slice(0, this.placed)) this.lift(stone, 1);
    this.settle();
    this.portal.visible = gate.open;
    if (gate.open) this.glow();
    stage.on('gateOpened', () => {
      const { open } = this.portal.material.uniforms;
      this.portal.visible = true;
      stage.tween(1.1, (k) => (open!.value = k * OPEN));
      if (distance(GATE, stage.game.home.hero.position) < 25) stage.shake(0.3);
      stage.sparks.burst({ x: GATE.x, y: 2, z: GATE.z }, palette.portalOpens, 36, {
        speed: 7,
        up: 6,
        life: 1.1,
        gravity: 3,
      });
      this.glow();
    });
  }
  update(): void {
    this.place(this.stonesNow);
    if (!this.portal.visible || !now(7)) return;
    this.stage.sparks.add(
      { x: GATE.x + random(-0.8, 0.8), y: random(0.6, 2.6), z: GATE.z + random(-0.8, 0.8) },
      palette.portalHomeSparks,
      { velocity: [random(-0.4, 0.4), random(0.4, 1.1), random(-0.4, 0.4)], size: 0.22, life: 1.6 },
    );
  }

  dispose(): void {
    this.unsettle();
  }

  /** Lifts what belongs in place by now. */
  private place(count: number): void {
    const { stage } = this;
    for (const stone of this.arch.loose.slice(this.placed, count)) {
      this.moving += 1;
      this.unsettle();
      stage.tween(
        0.6,
        (k) => this.lift(stone, ease.inOut(k)),
        () => {
          stage.dust({ x: GATE.x, y: stone.to.y, z: GATE.z }, 4, 0.18);
          this.moving -= 1;
          if (!this.moving) this.settle();
        },
      );
    }
    this.placed = Math.max(this.placed, count);
  }
  private settle(): void {
    const { object } = this.arch;
    this.still = build(bake(object));
    this.gate.add(this.still);
    object.visible = false;
  }
  private unsettle(): void {
    this.arch.object.visible = true;
    if (!this.still) return;
    for (const mesh of this.still.children) if (isSolidMesh(mesh)) mesh.geometry.dispose();
    this.still.removeFromParent();
    this.still = null;
  }

  private get stonesNow(): number {
    const { gate, crew } = this.stage.game.home;
    const build = crew.of('gate');
    const built = gate.open ? 1 : build ? crew.partOf(build) : 0;
    const part = BY_MATERIAL * delivered(gate) + (1 - BY_MATERIAL) * built;
    return Math.floor(part * this.arch.loose.length + 0.001);
  }
  private lift({ mesh, from, fromTurn, to, toTurn }: (typeof this.arch.loose)[number], k: number): void {
    mesh.position.lerpVectors(from, to, k);
    mesh.position.y += Math.sin(k * Math.PI) * 1.3;
    const left = 1 - k;
    mesh.rotation.set(fromTurn.x * left, fromTurn.y * left, fromTurn.z * left + toTurn.z * k);
  }
  private glow(): void {
    this.stage.halo({ x: GATE.x, y: 2, z: GATE.z }, palette.portalHome[0], 7, true);
  }
}
