import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { WorldId } from '../app/screens';
import { controls } from '../app/controls';
import type { Game } from '../core/game';
import { HOME_ISLAND, HOME_RIVER } from '../core/home/island';
import { Relief } from '../core/home/relief';
import { LANDS } from '../core/home/sea';
import { Land } from './engine/land';
import type { Models } from './engine/models';
import { Stage, type View } from './engine/stage';
import { BowView } from './home/bowView';
import { decor } from './home/decor';
import { CloudsView } from './home/cloudsView';
import { EntrancesView } from './home/entrancesView';
import { FieldsView } from './home/fieldsView';
import { WildView } from './home/wildView';
import { FiresView } from './home/firesView';
import { FishingView } from './home/fishingView';
import { GrassView } from './home/grassView';
import { GhostView } from './home/ghostView';
import { HillsView } from './home/hillsView';
import { HousePlanView } from './home/housePlanView';
import { GroundView } from './home/groundView';
import { WindView } from './home/windView';
import { WindowsView } from './home/windowsView';
import { GuideView } from './home/guideView';
import { HelpersView } from './home/helpersView';
import { HeroView } from './home/heroView';
import { HelmView } from './home/helmView';
import { HOME_FOV, HOME_SHADOW, HOME_YAW, HomeCamera } from './home/homeCamera';
import { KitchenView } from './home/kitchenView';
import { LooseView } from './home/looseView';
import { MineView } from './home/mineView';
import { MiniMapView } from './home/miniMapView';
import { NewsView } from './home/newsView';
import { OverviewView } from './home/overviewView';
import { PensView } from './home/pensView';
import { PiecesView } from './home/piecesView';
import { PlantsView } from './home/plantsView';
import { SitesView } from './home/sitesView';
import { RiverView } from './home/riverView';
import { SceneryView } from './home/sceneryView';
import { BonesView } from './home/bonesView';
import { EldersView } from './home/eldersView';
import { HidingView } from './home/hidingView';
import { ForgeView } from './home/forgeView';
import { KnackView } from './home/knackView';
import { ScoutView } from './home/scoutView';
import { meadow } from './home/meadow';
import { SeaView } from './home/seaView';
import { ShoreView } from './home/shoreView';
import { SkyView } from './home/skyView';
import { SpotView } from './home/spotView';
import { StorageView } from './home/storageView';
import { GreatFireView } from './home/greatFireView';
import { NeighborsView } from './home/neighborsView';
import { CatchingView } from './home/catchingView';
import { HerdsView } from './home/herdsView';
import { DeerView } from './home/deerView';
import { StalkView } from './home/stalkView';
import { LivestockView } from './home/livestockView';
import { StrangersView } from './home/strangersView';
import { TraderView } from './home/traderView';
import { VillageView } from './home/villageView';
import { TreasureView } from './home/treasureView';
import { WeatherView } from './home/weatherView';
import { BuildsView } from './home/buildsView';
import { WorksView } from './home/worksView';
import { palette } from './palette';
import { WardrobeView } from './home/wardrobeView';
import { WaystonesView } from './home/waystonesView';
import { BeamsView } from './dungeon/beamsView';
import { BellsView } from './dungeon/bellsView';
import { CasksView } from './dungeon/casksView';
import { Depths } from './dungeon/depths';
import { DropsView } from './dungeon/dropsView';
import { FighterView } from './dungeon/fighterView';
import { FoesView } from './dungeon/foesView';
import { HallsView } from './dungeon/hallsView';
import { LightsView } from './dungeon/lightsView';
import { RattleView } from './dungeon/rattleView';
import { DUNGEON_FOV, DungeonCamera } from './dungeon/dungeonCamera';

/** A world is a stage with views on it, in the order in which they update. */
export interface World {
  stage: Stage;
  views: View[];
  /** Turns the thumb stick into a direction in the world. Runs before the simulation. */
  steer: () => void;
}
interface Setting {
  gl: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  models: Models;
  game: Game;
}

export const worlds: Record<WorldId, (setting: Setting) => World> = {
  home(setting) {
    const { home } = setting.game;
    const relief = new Relief();
    const stage = new Stage({ ...setting, fov: HOME_FOV, shadow: HOME_SHADOW, relief });
    stage.land = new Land(LANDS, meadow, palette.homeSea, HOME_RIVER, relief);
    // Before the others, so that they find the ground as it is.
    const hills = new HillsView(stage, relief);
    stage.root.add(stage.land.object);
    const ground = new GroundView(stage, stage.land.wear);
    const pieces = new PiecesView(stage);
    const ghost = new GhostView(stage);
    const hero = new HeroView(stage);
    const sites = new SitesView(stage);
    const plants = new PlantsView(stage);
    const camera = new HomeCamera(stage, ghost, pieces);
    controls.ground = camera;
    return {
      stage,
      views: [
        hills,
        new WeatherView(stage),
        decor(stage),
        new GrassView(stage),
        new FiresView(stage),
        new RiverView(stage, HOME_ISLAND, HOME_RIVER),
        plants,
        sites,
        new HidingView(stage, plants),
        new EldersView(stage),
        new BonesView(stage),
        new SceneryView(stage),
        new MineView(stage),
        new SeaView(stage),
        ground,
        pieces,
        new FieldsView(stage, pieces),
        new PensView(stage, pieces),
        new WorksView(stage),
        new WildView(stage, pieces),
        new WindowsView(stage, pieces),
        new StorageView(stage),
        new LooseView(stage),
        hero,
        new FishingView(stage, hero),
        new KitchenView(stage),
        new HelpersView(stage),
        new BuildsView(stage),
        new StrangersView(stage),
        new HerdsView(stage),
        new CatchingView(stage, hero),
        new DeerView(stage),
        new LivestockView(stage),
        ...stage.game.home.greatFires.list.map((fire) => new GreatFireView(stage, fire)),
        new NeighborsView(stage),
        new ShoreView(stage),
        new VillageView(stage),
        new TraderView(stage),
        new TreasureView(stage),
        new EntrancesView(stage),
        new ScoutView(stage),
        new WaystonesView(stage),
        new HousePlanView(stage),
        ghost,
        camera,
        new BowView(stage, camera.eyes),
        new SkyView(stage),
        new CloudsView(stage),
        new GuideView(stage),
        new KnackView(stage, sites),
        new ForgeView(stage, hero),
        // After the camera, because its signs hang in the world.
        new StalkView(stage),
        new NewsView(stage),
        new SpotView(stage),
        new OverviewView(stage),
        new MiniMapView(stage),
        new WindView(stage),
        new HelmView(stage),
        new WardrobeView(stage, setting.gl),
      ],
      steer() {
        const { look } = controls;
        const { x, y, amount } = controls.stick;
        const { stalk } = home;
        // On a hunt the thumb walks where the hunter looks, and a finger of the other hand turns the view.
        if (stalk.active) camera.eyes.drag(look.x, look.y);
        look.x = look.y = 0;
        home.input.heading = stalk.active ? stalk.look + Math.atan2(-x, -y) : Math.atan2(x, y) + HOME_YAW;
        home.input.amount = amount;
        home.input.across = x;
        home.input.up = -y;
      },
    };
  },
  dungeon(setting) {
    const { trip } = setting.game;
    if (!trip) throw new Error('There is no trip to show');
    const relief = new Depths(trip.plan);
    const stage = new Stage({ ...setting, fov: DUNGEON_FOV, shadow: 15, fog: DARK, relief });
    const halls = new HallsView(stage, trip);
    const fighter = new FighterView(stage, trip);
    const camera = new DungeonCamera(stage, trip, halls, fighter);
    const casks = new CasksView(stage, trip);
    const lights = new LightsView(stage, trip, fighter);
    const bells = new BellsView(stage, trip);
    const beams = new BeamsView(stage, trip);
    const guide = new RattleView(stage, trip);
    return {
      stage,
      views: [
        halls,
        casks,
        lights,
        bells,
        beams,
        guide,
        fighter,
        new FoesView(stage),
        new DropsView(stage),
        camera,
      ],
      steer() {
        const { x, y, amount } = controls.stick;
        trip.input.heading = camera.yaw + Math.atan2(-x, -y);
        trip.input.amount = amount;
      },
    };
  },
};
/** Paces from the camera in which the halls fade into the dark. */
const DARK = [17, 40] as const;
