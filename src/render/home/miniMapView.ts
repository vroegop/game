import { overlay } from '../../app/overlay';
import { placeOf } from '../../core/home/guide';
import { mooringOf } from '../../core/home/sea';
import { distance, type Vec2 } from '../../core/math';
import { type ChartView, drawChart, drawHaze, headingOnChart, onChart } from '../chart';
import { frame } from '../engine/frame';
import type { Stage, View } from '../engine/stage';

/** Paces from the boat to the edge of the map: close by for a raft, further for a boat that crosses the sea. */
const SHOWN = { raft: 66, further: 100 };
/** The drawing is so much larger than what shows, so it can glide before it is drawn again. As in CSS. */
const MARGIN = 1.7;
/** Part of the margin that the boat may use up. */
const REDRAW = 0.8;
/** Size of the round map in CSS pixels, and how far from its middle a pin can be. As in CSS. */
const SIZE = 132;
const RIM = 52;
/** Two places this close are one on the map. */
const NEAR = 14;
/** Seconds between looks at where the quest leads. */
const LOOK = 0.5;

/** The small map at sea. The interface makes its parts, and this moves them. */
export class MiniMapView implements View {
  private readonly stage: Stage;
  private canvas: HTMLElement | null = null;
  private view: ChartView | null = null;
  private seen = -1;
  private look = 0;
  private goal: Vec2 | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
  }

  update(): void {
    const chart = overlay.get('minimap-chart') as HTMLCanvasElement | undefined;
    if (!chart) return void (this.canvas = null);
    const { home } = this.stage.game;
    const { boat, explorer } = home;
    const { position, heading } = boat.body;
    const half = boat.info.reach === Infinity ? SHOWN.further : SHOWN.raft;
    const { view } = this;
    if (chart !== this.canvas || !view || distance(view, position) > half * (MARGIN - 1) * REDRAW) {
      this.canvas = chart;
      this.view = { x: position.x, z: position.z, half: half * MARGIN };
      this.seen = -1;
      drawChart(chart, home, this.view);
    }
    if (explorer.version !== this.seen) {
      this.seen = explorer.version;
      drawHaze(overlay.get('minimap-fog') as HTMLCanvasElement, explorer, this.view!);
    }
    const { left, top } = onChart(position, this.view!);
    const sheet = overlay.get('minimap-sheet');
    if (sheet) sheet.style.transform = `translate(${percent(0.5 - left)}, ${percent(0.5 - top)})`;
    const arrow = overlay.get('minimap-boat');
    if (arrow) arrow.style.rotate = `${headingOnChart(heading).toFixed(3)}rad`;

    this.look -= frame.delta;
    if (this.look <= 0) {
      this.look = LOOK;
      const target = home.guide.landmark();
      this.goal = target && placeOf(target);
    }
    const around = { x: position.x, z: position.z, half };
    const dock = mooringOf(boat.id ?? 'raft');
    // One pin is enough when the quest leads to the dock.
    this.pin('minimap-home', this.goal && distance(this.goal, dock) < NEAR ? null : dock, around);
    this.pin('minimap-goal', this.goal, around);
  }

  /** Something beyond the map stays on its edge and shows the way. */
  private pin(name: string, at: Vec2 | null, view: ChartView): void {
    const element = overlay.get(name);
    if (!element) return;
    element.style.visibility = at ? 'visible' : 'hidden';
    if (!at) return;
    const { left, top } = onChart(at, view);
    const [x, y] = [(left - 0.5) * SIZE, (top - 0.5) * SIZE];
    const k = Math.min(1, RIM / Math.max(1, Math.hypot(x, y)));
    element.style.transform = `translate(${(x * k).toFixed(1)}px, ${(y * k).toFixed(1)}px)`;
  }
}
const percent = (part: number) => `${(part * 100).toFixed(2)}%`;
