import { dungeonAt, LANDMARK_IDS } from '../../core/data';
import { placeOf } from '../../core/home/guide';
import type { Camp } from '../../core/home/camps';
import { LANDMARK_SPOTS } from '../../core/home/layout';
import { inVillage } from '../../core/home/villageLayout';
import type { Vec2 } from '../../core/math';
import { campSign, dungeonSign, overlay } from '../../app/overlay';
import { headingOnChart } from '../chart';
import { campEdge } from '../craft/marks';
import type { Stage, View } from '../engine/stage';
import { LOOKS } from './sceneryView';

/** From here on, signs take the place of details. */
export const SIGNS_FROM = 0.5;

/** The sign of the village hangs over its largest house, so that the one of the stall has room. */
const HALL = inVillage([0, -12.9]);

/** How clearly the edge of a camp shows. */
const EDGE_SHOWS = 0.55;

/**
 * The signs of the view from above, and a line around the ground of every camp. They stand where the
 * player has been, and clouds hide the rest.
 */
export class OverviewView implements View {
  private readonly stage: Stage;
  private readonly edges: ReturnType<typeof campEdge>[] = [];
  private camps: readonly Camp[] = [];
  private version = -1;

  constructor(stage: Stage) {
    this.stage = stage;
  }

  update(): void {
    const { stage } = this;
    this.drawEdges();
    if (stage.overview < SIGNS_FROM) return;
    const { hero, boat, guide } = stage.game.home;
    const { position, heading } = hero;
    overlay.place('far-hero', stage.toScreen(position.x, 3.4, position.z));
    overlay.get('far-hero')?.style.setProperty('--turn', `${headingOnChart(heading)}rad`);
    for (const camp of this.camps) this.place(campSign(camp), camp.bed ?? camp, 3.6);
    // Where the quest leads already has the sign of the quest.
    const goal = guide.landmark();
    const next = goal && placeOf(goal);
    const { dungeons } = stage.game.home;
    for (const id of dungeons.known)
      this.place(dungeonSign(id), goal?.type === 'dungeon' && goal.id === id ? null : dungeonAt(id), 5);
    this.place('far-boat', goal?.type === 'boat' ? null : boat.body.position, 3.2);
    const { wreck, hasSalvage, treasure } = stage.game.home.surprises;
    this.place('far-wreck', goal?.type === 'wreck' || !hasSalvage ? null : wreck, 3);
    const atVillage = goal?.type === 'village' || goal?.type === 'trader';
    this.place('far-village', atVillage || !stage.game.home.village.known ? null : HALL, 6);
    this.place('far-treasure', goal?.type === 'treasure' ? null : treasure.at, 1.4);
    for (const fire of stage.game.home.greatFires.list) {
      const isGoal = (goal?.type === 'greatfire' || goal?.type === 'board') && goal.fire === fire.id;
      this.place(`far-fire-${fire.id}`, isGoal ? null : fire, fire.isLit ? 6 : 3);
    }
    for (const id of LANDMARK_IDS) {
      const spot = LANDMARK_SPOTS[id];
      const taken = next && next.x === spot.x && next.z === spot.z;
      this.place(`far-${id}`, taken ? null : spot, LOOKS[id].height);
    }
  }

  dispose(): void {
    for (const { geometry, material } of this.edges) {
      geometry.dispose();
      material.dispose();
    }
  }

  /** Shows how far the player can build around each fire. */
  private drawEdges(): void {
    const { stage, edges } = this;
    const { camps, pieces } = stage.game.home;
    if (pieces.version !== this.version) {
      this.version = pieces.version;
      this.camps = camps.used;
    }
    while (edges.length < this.camps.length) {
      const edge = campEdge();
      edges.push(edge);
      stage.stand(edge);
    }
    edges.forEach((edge, i) => {
      const camp = this.camps[i];
      edge.visible = camp !== undefined && stage.overview > 0.01;
      if (!camp || !edge.visible) return;
      edge.position.set(camp.x, 0.05, camp.z);
      edge.scale.setScalar(camp.radius);
      edge.material.opacity = stage.overview * EDGE_SHOWS;
    });
  }
  private place(sign: string, at: Vec2 | null, height: number): void {
    const { stage } = this;
    overlay.place(sign, at && stage.game.home.explorer.knows(at) ? stage.toScreen(at.x, height, at.z) : null);
  }
}
