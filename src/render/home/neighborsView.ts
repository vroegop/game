import type { Object3D } from 'three';
import { overlay } from '../../app/overlay';
import type { FolkId } from '../../core/data';
import type { Neighbor } from '../../core/home/folk';
import { distance } from '../../core/math';
import type { MoveId } from '../../core/sim/body';
import { Figure } from '../engine/figure';
import { isSolidMesh, type SolidMesh } from '../engine/geometry';
import type { Models } from '../engine/models';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';
import { BasketHand } from './basketHand';
import { LOOKS_OF } from './helpersView';
import { SIGNS_FROM } from './overviewView';
import { snore } from './snore';

const DRAWN = 45;
const DRAWN_ABOVE = 90;
const SIGN_DISTANCE = 13;
const PARTY = 14;

/** What each of them has in the hand while they work. */
const TOOLS: Partial<Record<FolkId, { move: MoveId; make: (models: Models) => Object3D }>> = {
  torben: { move: 'hammer', make: (models) => models.make('hammer') },
  wren: { move: 'dig', make: (models) => models.make('shovel') },
  kiri: { move: 'hammer', make: (models) => models.make('hammer') },
  idris: { move: 'hammer', make: (models) => models.make('hammer') },
  moss: { move: 'dig', make: (models) => models.make('shovel') },
  nils: { move: 'chop', make: (models) => models.make('axe') },
  runa: { move: 'mine', make: (models) => models.make('pickaxe') },
};

interface Shown {
  figure: Figure;
  works: boolean;
  solid: SolidMesh[];
  basket: BasketHand;
}

/** The people of the village. A sign above them says when the player has what they asked for. */
export class NeighborsView implements View {
  private readonly stage: Stage;
  private readonly shown = new Map<Neighbor, Shown>();

  /** A Great Fire was just lit. Nobody asks for anything now. */
  private party = false;

  constructor(stage: Stage) {
    this.stage = stage;
    stage.on('fireLit', () => {
      this.party = true;
      stage.after(PARTY, () => (this.party = false));
    });
    stage.on('favorDone', ({ id, up }) => {
      const at = stage.game.home.folk.neighbor(id)?.body.position;
      if (!at || !up) return;
      stage.sparks.burst({ x: at.x, y: 2.2, z: at.z }, palette.hearts, 16, { speed: 2.6, up: 3.4 });
    });
  }
  update(): void {
    const { stage } = this;
    const { folk, hero } = stage.game.home;
    for (const neighbor of folk.living) {
      const { body, id } = neighbor;
      let shown = this.shown.get(neighbor);
      // Whoever lives across the sea is made when the player gets there.
      if (!shown && distance(body.position, hero.position) > DRAWN_ABOVE) continue;
      if (!shown) {
        const figure = new Figure(stage.models, body, LOOKS_OF[id]);
        shown = { figure, works: false, solid: [], basket: new BasketHand(stage.models, figure) };
        const { solid } = shown;
        shown.figure.object.traverse((node) => isSolidMesh(node) && solid.push(node));
        this.shown.set(neighbor, shown);
        stage.stand(shown.figure.object);
      }
      const { figure } = shown;
      const away = distance(body.position, hero.position);
      figure.object.visible = away < (stage.overview ? DRAWN_ABOVE : DRAWN);
      const calls =
        !this.party && !neighbor.fire.isReady && folk.canGrant(neighbor) && !neighbor.asleep && !hero.busy;
      const near = stage.overview > SIGNS_FROM ? figure.object.visible : away < SIGN_DISTANCE;
      const { x, z } = body.position;
      overlay.place(`folk-${id}`, calls && near && !body.hidden ? stage.toScreen(x, 2.75, z) : null);
      if (!figure.object.visible) continue;
      // From high up nobody sees whose shadow it is.
      for (const mesh of shown.solid) mesh.castShadow = stage.overview < SIGNS_FROM;
      const tool = TOOLS[id];
      const works = !!tool && body.action?.move === tool.move;
      if (works !== shown.works) {
        shown.works = works;
        figure.hold('right', works ? tool.make(stage.models) : null);
      }
      if (neighbor.asleep) snore(stage, body);
      figure.update();
      shown.basket.update(neighbor.carrying);
    }
  }
}
