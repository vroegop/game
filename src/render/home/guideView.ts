import { pictureUrl, type PictureId } from '../../assets/pictures';
import type { LandmarkId } from '../../core/data';
import type { Landmark } from '../../core/home/guide';
import { clamp } from '../../core/math';
import { overlay } from '../../app/overlay';
import { useGame } from '../../app/store';
import { pointer } from '../craft/marks';
import { frame } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { TREE_HEIGHT } from './plantsView';
import { SIGNS_FROM } from './overviewView';
import { LOOKS } from './sceneryView';

/** The part of the page where a landmark counts as visible. */
const MARGIN = { side: 40, top: 188, bottom: 170 };
/** Pixels between the middle of the quest sign and what it points at. */
const SIGN_ABOVE = 42;

function spotOf(landmark: Landmark): { x: number; z: number; height: number; small: boolean } {
  switch (landmark.type) {
    case 'plant': {
      const { plant } = landmark;
      const height = plant.type === 'tree' ? TREE_HEIGHT * plant.size : 2.7;
      return { x: plant.x, z: plant.z, height, small: false };
    }
    case 'loose':
      return { x: landmark.loose.x, z: landmark.loose.z, height: 1.2, small: true };
    case 'piece':
      return { x: landmark.piece.x, z: landmark.piece.z, height: 3.4, small: false };
    case 'plan':
      return { ...landmark.at, height: 4.6, small: false };
    case 'water':
      return { ...landmark.at, height: 1.1, small: true };
    case 'fire':
      return { ...landmark.at, height: 2, small: true };
    case 'person':
      return { ...landmark.at, height: 4, small: true };
    case 'dock':
      return { ...landmark.at, height: 2.6, small: false };
    case 'boat':
      return { ...landmark.at, height: 3.6, small: false };
    case 'islet':
      return { ...landmark.at, height: 5, small: false };
    case 'camp':
      return { ...landmark.at, height: 2.4, small: false };
    case 'place':
      return { ...landmark.at, height: LOOKS[landmark.id].height + 1, small: false };
    case 'gate':
      return { x: landmark.gate.x, z: landmark.gate.z, height: 5.2, small: false };
  }
}

function pictureOf(landmark: Landmark, isKnown: (id: LandmarkId) => boolean): PictureId {
  switch (landmark.type) {
    case 'plant':
      return landmark.plant.type === 'tree' ? 'tree' : landmark.plant.kind;
    case 'loose':
      return landmark.loose.what;
    case 'piece':
      return landmark.piece.id;
    case 'plan':
      return 'house';
    case 'water':
      return 'fish';
    case 'fire':
      return 'grilled';
    case 'person':
      return landmark.id;
    case 'dock':
      return 'dock';
    case 'boat':
      return 'raft';
    case 'islet':
      return 'map';
    case 'place':
      return isKnown(landmark.id) ? landmark.id : 'map';
    case 'camp':
      return 'campfire';
    case 'gate':
      return 'gate';
  }
}

/** Points to where the pinned quest goes on: an arrow above it, or a sign at the edge of the screen. */
export class GuideView implements View {
  private readonly stage: Stage;
  private readonly arrow = pointer();
  private shown: PictureId | null = null;

  constructor(stage: Stage) {
    this.stage = stage;
    this.arrow.visible = false;
    stage.root.add(this.arrow);
  }

  update(): void {
    const { stage, arrow } = this;
    const { home, player } = stage.game;
    const { gate, dock } = home;
    overlay.place('gate-price', stage.toScreen(gate.x, 4.4, gate.z));
    overlay.place('dock-price', stage.toScreen(dock.x, 3, dock.z));
    const { at: planned } = home.plan;
    if (planned) overlay.place('house-price', stage.toScreen(planned.x, 2.9, planned.z));
    const ruin = home.repairs.near;
    if (ruin) {
      const at = home.repairs.edgeOf(ruin);
      overlay.place('repair-price', stage.toScreen(at.x, 2.9, at.z));
    }
    const hungry = home.hungryFurnace;
    if (hungry) overlay.place('furnace-need', stage.toScreen(hungry.x, 3.1, hungry.z));

    const { questOpen } = useGame.getState();
    // The arrow always helps until the first copper tool. After that it shows for a while with every step.
    const above = stage.overview > SIGNS_FROM;
    const wanted = player.quests.learning || questOpen || above;
    const busy =
      home.isWaiting || home.fishing.phase || home.builder.active || home.sheetOpen || home.night.now;
    const free = home.playing && !busy;
    const landmark = wanted && free ? home.guide.landmark() : null;
    const working = landmark?.type === 'plant' && landmark.plant === home.target;
    arrow.visible = false;
    if (!landmark || working) return overlay.place('edge', null);

    const { x, z, height, small } = spotOf(landmark);
    const screen = stage.toScreen(x, height * 0.5, z);
    if (screen && !this.offScreen(screen)) {
      if (above) {
        // From high up a sign that points down is easier to find than the arrow.
        const at = stage.toScreen(x, height, z)!;
        overlay.place('edge', { x: at.x, y: at.y - SIGN_ABOVE });
        overlay.get('edge')?.style.setProperty('--angle', '90deg');
        return this.show(this.pictureOf(landmark));
      }
      arrow.visible = true;
      const hop = Math.abs(Math.sin(frame.time * 3.2)) * 0.45;
      const size = small ? 0.62 : 0.95;
      arrow.position.set(x, height + (small ? 0 : 0.3) + hop * size, z);
      arrow.scale.setScalar(size);
      arrow.rotation.y = frame.time * 1.8;
      return overlay.place('edge', null);
    }
    if (!screen) return overlay.place('edge', null);
    this.pointFromEdge(screen);
    this.show(this.pictureOf(landmark));
  }

  private pictureOf(landmark: Landmark): PictureId {
    const { found } = this.stage.game.home.explorer;
    return pictureOf(landmark, (id) => found.includes(id));
  }
  private show(picture: PictureId): void {
    if (picture === this.shown) return;
    this.shown = picture;
    overlay.get('edge')?.querySelector('img')?.setAttribute('src', pictureUrl(picture));
  }
  private offScreen({ x, y }: { x: number; y: number }): boolean {
    const { innerWidth, innerHeight } = window;
    return x < 6 || x > innerWidth - 6 || y < MARGIN.top - 108 || y > innerHeight - MARGIN.bottom + 90;
  }
  private pointFromEdge(to: { x: number; y: number }): void {
    const middle = { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const dx = to.x - middle.x;
    const dy = to.y - middle.y;
    const roomX = middle.x - MARGIN.side;
    const roomY = middle.y - (dy < 0 ? MARGIN.top : MARGIN.bottom);
    const k = clamp(Math.min(roomX / Math.abs(dx || 1), roomY / Math.abs(dy || 1)), 0, 1);
    overlay.place('edge', { x: middle.x + dx * k, y: middle.y + dy * k });
    overlay.get('edge')?.style.setProperty('--angle', `${Math.atan2(dy, dx)}rad`);
  }
}
