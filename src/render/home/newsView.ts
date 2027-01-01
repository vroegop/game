import { pictureUrl, type PictureId } from '../../assets/pictures';
import { overlay } from '../../app/overlay';
import type { Surprises } from '../../core/home/surprises';
import { distance, type Vec2 } from '../../core/math';
import type { Stage, View } from '../engine/stage';
import { atEdge, giveWay, offScreen, pointFromEdge, showOnSign } from './edgeSign';
import { SIGNS_FROM } from './overviewView';

type Calling = NonNullable<Surprises['calling']>['id'];
const PICTURES: Record<Calling, PictureId> = {
  storm: 'flotsam',
  trader: 'trader',
  treasure: 'treasuremap',
};
/** The quest leads to the same place when it is this close. */
const SAME = 3;

/** A second sign at the edge of the screen, for what the night brought. */
export class NewsView implements View {
  private readonly stage: Stage;
  private shown: Calling | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
  }

  update(): void {
    const { stage } = this;
    const { home } = stage.game;
    const busy =
      !home.playing ||
      home.isWaiting ||
      home.fishing.phase ||
      home.isPlanning ||
      home.sheetOpen ||
      home.night.now;
    const { calling } = home.surprises;
    if (busy || !calling || stage.overview > SIGNS_FROM) return this.hide();
    const { id, at } = calling;
    const to = stage.toScreen(at.x, 1, at.z);
    if (!to || !offScreen(to)) return this.hide();
    const quest = this.questSign();
    if (quest && distance(quest.goal, at) < SAME) return this.hide();
    const sign = atEdge(to);
    giveWay(sign, quest);
    pointFromEdge('news-edge', to, sign);
    if (id === this.shown) return;
    this.shown = id;
    showOnSign('news-edge', pictureUrl(PICTURES[id]));
  }

  private hide(): void {
    overlay.place('news-edge', null);
  }
  /** Where the sign of the quest is now, and what it points at. */
  private questSign(): { x: number; y: number; goal: Vec2 } | null {
    const goal = this.stage.game.home.guide.landmark();
    if (!goal || overlay.get('edge')?.style.visibility !== 'visible' || !('at' in goal)) return null;
    const to = this.stage.toScreen(goal.at.x, 1, goal.at.z);
    return to && { ...atEdge(to), goal: goal.at };
  }
}
