import { Color, Group, MeshLambertMaterial } from 'three';
import { roleOf } from '../../core/data';
import type { Piece } from '../../core/home/pieces';
import { block, shapes } from '../craft/block';
import { bake } from '../engine/geometry';
import type { Flock } from '../engine/flock';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import type { PiecesView } from './piecesView';

interface Window {
  piece: Piece;
  slot: number;
  height: number;
  dark: () => void;
}
const MIDDLE = 1.2;

/** Every other wall of a house gets a window. They light up when it gets dark. */
export class WindowsView implements View {
  private readonly stage: Stage;
  private readonly pieces: PiecesView;
  private readonly material = new MeshLambertMaterial({ vertexColors: true, flatShading: true });
  private readonly light = { value: new Color() };
  private readonly flock: Flock;
  private windows: Window[] = [];
  private version = -1;

  constructor(stage: Stage, pieces: PiecesView) {
    this.stage = stage;
    this.pieces = pieces;
    const { light, material } = this;
    // The glass is the only blue part, so frame and light need one draw call.
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uLight = light;
      shader.fragmentShader =
        'uniform vec3 uLight;\n' +
        shader.fragmentShader.replace(
          '#include <emissivemap_fragment>',
          'totalEmissiveRadiance += uLight * step(vColor.r, vColor.b);',
        );
    };
    const window = new Group();
    const { post, woodEnd } = palette;
    block(window, shapes.box, { color: post, at: [0, MIDDLE, 0], size: [0.92, 0.84, 0.54] });
    block(window, shapes.box, { color: woodEnd, at: [0, MIDDLE - 0.46, 0], size: [1.04, 0.1, 0.66] });
    for (const x of [-0.19, 0.19])
      for (const y of [-0.17, 0.17])
        block(window, shapes.box, {
          color: palette.window.day,
          at: [x, MIDDLE + y, 0],
          size: [0.32, 0.28, 0.58],
        });
    this.flock = stage.flock(
      bake(window, () => material),
      { cast: false, small: true },
    );
  }

  update(): void {
    const { pieces } = this.stage.game.home;
    if (pieces.version !== this.version) this.sync();
    const lit = Math.max(0, (this.stage.glow - 0.45) / 0.55);
    this.light.value.set(palette.window.lit).multiplyScalar(Math.min(1, lit * 1.6));
    for (const window of this.windows) {
      const height = this.pieces.heightOf(window.piece);
      if (height === window.height) continue;
      window.height = height;
      const { x, z, turn } = window.piece;
      this.flock.set(window.slot, x, 0, z, (turn * Math.PI) / 2, height ? 1 : 0.001, height || 0.001);
    }
  }
  dispose(): void {
    this.material.dispose();
  }

  private sync(): void {
    const { pieces } = this.stage.game.home;
    this.version = pieces.version;
    for (const { slot, dark } of this.windows) {
      this.flock.remove(slot);
      dark();
    }
    this.windows = this.chosen().map((piece) => ({
      piece,
      slot: this.flock.add(piece.x, 0, piece.z, (piece.turn * Math.PI) / 2),
      height: 1,
      dark: this.stage.halo({ x: piece.x, y: MIDDLE, z: piece.z }, palette.lamp, 2.8),
    }));
  }
  private chosen(): Piece[] {
    const { pieces } = this.stage.game.home;
    const chosen = new Set<Piece>();
    for (const { squares } of pieces.rooms) {
      const inside = new Set(squares.map(String));
      // The four sides of the house, each a row of walls.
      const rows = new Map<string, Piece[]>();
      for (const [x, z] of squares)
        for (const [dx, dz] of [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ] as const) {
          if (inside.has(String([x + dx * 2, z + dz * 2]))) continue;
          const piece = pieces.at(`e${x + dx},${z + dz}`);
          // A trophy needs the wall for itself.
          if (!piece || roleOf(piece.id) !== 'wall' || pieces.hungOn(piece)) continue;
          const row = `${dx},${dz},${dx ? x : z}`;
          rows.set(row, [...(rows.get(row) ?? []), piece]);
        }
      for (const row of rows.values())
        row
          .sort((a, b) => a.x + a.z - b.x - b.z)
          .filter((_, i) => i % 2 === 0)
          .forEach((piece) => chosen.add(piece));
    }
    return [...chosen];
  }
}
