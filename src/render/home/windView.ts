import { overlay } from '../../app/overlay';
import { lerp } from '../../core/math';
import { headingOnChart } from '../chart';
import { windLines } from '../craft/wind';
import { calm, frame, random, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';

/** Lines in the air at once. A few are long and curl, the others are short and fill the space between. */
const LINES = 15;
const LONG = 6;
/** How clearly they show. */
const POWER = { sea: 0.72, dock: 0.35, hunt: 0.5 };
/** In front of the eyes of a hunter they are thin, and not too close. */
const WIDTH = { above: 0.17, high: 0.45, eyes: 0.032 };
const AHEAD = 9;
/** Seconds that a line lives. */
const LIFE = { long: [2.6, 3.6], short: [1.5, 2.3] } as const;
/** Paces around the boat, along and across the wind, and above the water. */
const ROOM = { along: 11, across: 10, low: 0.7, high: 3 };
/** From these parts of its speed on, a boat has the wind with it, or against it. */
const FAST = 1.02;
const SLOW = 0.72;

/** The wind: lines that flow through the air around the boat, and the dial that shows how the boat lies to it. */
export class WindView implements View {
  private readonly stage: Stage;
  private readonly lines = windLines(LINES);
  private readonly age = new Float32Array(LINES);
  private readonly life = new Float32Array(LINES).fill(1);

  constructor(stage: Stage) {
    this.stage = stage;
    stage.root.add(this.lines.mesh);
    // Not all at the same moment.
    for (let i = 0; i < LINES; i++) this.age[i] = 1 - (i / LINES) * 2.4;
  }

  update(): void {
    this.turnDial();
    const { stage, lines } = this;
    const { home } = stage.game;
    const { power, mesh, line, width } = lines;
    const wanted = home.boat.aboard
      ? POWER.sea
      : home.stalk.active
        ? POWER.hunt
        : home.onDock && home.boat.built
          ? POWER.dock
          : 0;
    power.value += (wanted - power.value) * smooth(1.6);
    mesh.visible = power.value > 0.01;
    if (!mesh.visible) return;
    // From high up they have to be larger to be seen.
    width.value = lerp(lerp(WIDTH.above, WIDTH.high, stage.overview), WIDTH.eyes, stage.eyes);
    for (let i = 0; i < LINES; i++) {
      this.age[i]! += frame.delta / this.life[i]!;
      if (this.age[i]! >= 1) this.start(i);
      line.setX(i, Math.max(0, this.age[i]!));
    }
    line.needsUpdate = true;
  }

  /** A line starts upwind of the boat, so it flows through the picture. */
  private start(i: number): void {
    const { stage, lines } = this;
    const { wind, boat } = stage.game.home;
    const { position, heading } = boat.aboard ? boat.body : stage.game.home.hero;
    const long = i < LONG;
    const wide = lerp(1, 3.2, stage.overview);
    const length = (long ? random(11, 16) : random(4, 7)) * wide;
    const along = random(-ROOM.along, ROOM.along * 0.7) * wide - length / 2;
    const across = random(-ROOM.across, ROOM.across) * wide;
    const [sin, cos] = [Math.sin(wind.heading), Math.cos(wind.heading)];
    // Where the boat will be when the line is halfway.
    const lead = boat.aboard ? boat.speed * 1.2 : stage.eyes * AHEAD;
    this.age[i] = 0;
    const [least, most] = long ? LIFE.long : LIFE.short;
    this.life[i] = random(least, most);
    lines.from.setXYZW(
      i,
      position.x + Math.sin(heading) * lead + sin * along + cos * across,
      random(ROOM.low, ROOM.high),
      position.z + Math.cos(heading) * lead + cos * along - sin * across,
      wind.heading,
    );
    const curls = long && !calm && i % 2 === 0;
    lines.line.setXYZW(i, 0, length, random(0, 6.28), curls ? random(0.8, 1.15) * wide : 0);
    lines.from.needsUpdate = true;
  }

  private turnDial(): void {
    const dial = overlay.get('wind');
    if (!dial) return;
    const { wind, boat } = this.stage.game.home;
    const { heading } = boat.body;
    const [from, ship] = dial.querySelectorAll<SVGGElement>('[data-part]');
    if (from) from.style.rotate = `${headingOnChart(wind.eye).toFixed(3)}rad`;
    if (ship) ship.style.rotate = `${headingOnChart(heading).toFixed(3)}rad`;
    const part = wind.pace(heading);
    const pace = part > FAST ? 'fast' : part < SLOW ? 'slow' : 'fair';
    if (dial.dataset.pace !== pace) dial.dataset.pace = pace;
  }

  dispose(): void {
    const { geometry, material } = this.lines.mesh;
    geometry.dispose();
    material.dispose();
  }
}
