import { pictureUrl, type PictureId } from '../../assets/pictures';
import type { LandmarkId } from '../../core/data';
import type { Landmark } from '../../core/home/guide';
import { FIRE_PICTURES, landmarkPicture, treePicture } from '../../app/names';
import { overlay } from '../../app/overlay';
import { ui } from '../../app/scale';
import { useGame } from '../../app/store';
import { pointer } from '../craft/marks';
import { frame } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { TREE_HEIGHT } from './plantsView';
import { offScreen, pointFromEdge, showOnSign } from './edgeSign';
import { SIGNS_FROM } from './overviewView';
import { LOOKS } from './sceneryView';

/** Pixels between the middle of the quest sign and what it points at. */
const SIGN_ABOVE = 42;

/** How high the sign hangs above animals. */
const HERD_HEIGHT = { hen: 1.5, sheep: 2.1, cow: 2.9 } as const;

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
    case 'wild':
      return { ...landmark.at, height: 1.7, small: true };
    case 'herd':
      return { ...landmark.at, height: HERD_HEIGHT[landmark.who], small: true };
    case 'pen':
      return { ...landmark.at, height: 1.5, small: true };
    case 'hunt':
      return { ...landmark.at, height: 2.4, small: false };
    case 'elder':
      return { ...landmark.at, height: 5.2, small: false };
    case 'bones':
      return { ...landmark.at, height: 2.6, small: false };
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
    case 'wreck':
      return { ...landmark.at, height: 3, small: false };
    case 'trader':
      return { ...landmark.at, height: 4, small: true };
    case 'village':
      return { ...landmark.at, height: 6, small: false };
    case 'treasure':
      return { ...landmark.at, height: 1.9, small: true };
    case 'greatfire':
      return { x: landmark.at.x, z: landmark.at.z, height: 5.4, small: false };
    case 'board':
      return { ...landmark.at, height: 3.6, small: false };
    case 'home':
      return { ...landmark.at, height: 4.6, small: false };
    case 'place':
      return { ...landmark.at, height: LOOKS[landmark.id].height + 1, small: false };
    case 'waystone':
      return { ...landmark.at, height: 4.4, small: false };
    case 'dungeon':
      return { ...landmark.at, height: 4.6, small: false };
  }
}

function pictureOf(landmark: Landmark, isKnown: (id: LandmarkId) => boolean): PictureId {
  switch (landmark.type) {
    case 'plant':
      return landmark.plant.type === 'tree' ? treePicture(landmark.plant.kind) : landmark.plant.kind;
    case 'loose':
      return landmark.loose.what;
    case 'piece':
      return landmark.piece.id;
    case 'plan':
      return 'house';
    case 'wild':
      return landmark.crop;
    case 'herd':
      return landmark.who;
    case 'pen':
      return 'pen';
    case 'elder':
      return 'heartwood';
    case 'bones':
      return 'bones';
    case 'hunt':
      return 'deer';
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
    case 'wreck':
      return 'flotsam';
    case 'trader':
      return 'trader';
    case 'village':
      return 'village';
    case 'treasure':
      return 'treasuremap';
    case 'greatfire':
      return FIRE_PICTURES[landmark.fire];
    case 'board':
      return 'board';
    case 'home':
      return 'house';
    case 'place':
      return isKnown(landmark.id) ? landmarkPicture(landmark.id) : 'map';
    case 'camp':
      return 'campfire';
    case 'waystone':
      return 'waystone';
    case 'dungeon':
      return 'dungeon';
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
    stage.stand(this.arrow);
  }

  update(): void {
    const { stage, arrow } = this;
    const { home, player } = stage.game;
    const { dock } = home;
    overlay.place('dock-price', stage.toScreen(dock.x, 3, dock.z));
    const { at: planned } = home.plan;
    if (planned) overlay.place('house-price', stage.toScreen(planned.x, 2.9, planned.z));
    const ruin = home.repairs.near;
    if (ruin) {
      const at = home.repairs.edgeOf(ruin);
      overlay.place('repair-price', stage.toScreen(at.x, 2.9, at.z));
    }

    const greatFire = home.greatFireHere;
    if (greatFire.isNear) overlay.place('fire-price', stage.toScreen(greatFire.x, 4.2, greatFire.z));

    const { questOpen } = useGame.getState();
    // The arrow always helps until the first copper tool. After that it shows for a while with every step.
    const above = stage.overview > SIGNS_FROM;
    const wanted = player.quests.learning || questOpen || above || home.catching.brings !== null;
    // A look in the chest hides nothing.
    const waiting = home.isWaiting && home.menu?.id !== 'chest';
    const busy = waiting || home.fishing.phase || home.isPlanning || home.sheetOpen || home.night.now;
    const free = home.playing && !busy;
    const landmark = wanted && free ? home.guide.landmark() : null;
    const working = landmark?.type === 'plant' && landmark.plant === home.target;
    arrow.visible = false;
    overlay.place('goal', null);
    if (!landmark || working) return overlay.place('edge', null);

    const { x, z, height, small } = spotOf(landmark);
    const screen = stage.toScreen(x, height * 0.5, z);
    if (screen && !offScreen(screen)) {
      if (above) {
        // From high up a sign that points down is easier to find than the arrow.
        const at = stage.toScreen(x, height, z)!;
        overlay.place('edge', { x: at.x, y: at.y - SIGN_ABOVE * ui.scale });
        overlay.get('edge')?.style.setProperty('--angle', '90deg');
        return this.show(this.pictureOf(landmark));
      }
      arrow.visible = true;
      const hop = Math.abs(Math.sin(frame.time * 3.2)) * 0.45;
      const size = small ? 0.62 : 0.95;
      arrow.position.set(x, height + (small ? 0 : 0.3) + hop * size, z);
      arrow.scale.setScalar(size);
      arrow.rotation.y = frame.time * 1.8;
      // A tap on a tree works on it, so the arrow above one is left alone.
      if (landmark.type !== 'plant') overlay.place('goal', stage.toScreen(x, arrow.position.y, z));
      return overlay.place('edge', null);
    }
    if (!screen) return overlay.place('edge', null);
    pointFromEdge('edge', screen);
    this.show(this.pictureOf(landmark));
  }

  private pictureOf(landmark: Landmark): PictureId {
    const { found } = this.stage.game.home.explorer;
    return pictureOf(landmark, (id) => found.includes(id));
  }
  private show(picture: PictureId): void {
    if (picture === this.shown) return;
    this.shown = picture;
    showOnSign('edge', pictureUrl(picture));
  }
}
