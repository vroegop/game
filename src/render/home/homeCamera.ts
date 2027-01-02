import { Vector3 } from 'three';
import { FADE_SECONDS, SCENES, type PlaceId, type Pose, type Shot } from '../../app/scenes';
import { controls, type GroundPointer } from '../../app/controls';
import { useGame } from '../../app/store';
import { pieceInfo, roleOf, VILLAGE } from '../../core/data';
import { CAMP } from '../../core/home/island';
import { PAVED, SQUARE, VILLAGE_THINGS } from '../../core/home/villageLayout';
import { LANDMARK_SPOTS } from '../../core/home/layout';
import { angleDelta, clamp, distance, headingTo, lerp, type Vec2 } from '../../core/math';
import { calm, ease, frame, smooth } from '../engine/frame';
import type { Stage, View } from '../engine/stage';
import { audio } from '../../platform/audio';
import { palette } from '../palette';
import { Eyes, HAZE } from './eyes';
import type { GhostView } from './ghostView';
import type { PiecesView } from './piecesView';
import { TITLE_FAR, titleView, type Screen, type TitleView } from './titleView';

export const HOME_FOV = 25;
/** The camera looks from the south-east, so "up" on the screen is north-west. */
export const HOME_YAW = Math.PI / 4;
const DUSK = 0.61;
/** What the title screen shows. */
const TITLE_AT = { x: CAMP.x + 1, z: CAMP.z };
const FAR_FROM_HOME = 40;
/** Zoomed out: higher, steeper and with a wider lens, so the ground around the hero reads like a plan. */
const OVERVIEW = { fov: 42, tilt: 1.12, far: 100 };
/** On a hunt: how far ahead of the eyes the middle of the shadows is, and half their width. */
const HUNT_SHADOW = { ahead: 15, half: 21 };
/** While fishing: close to the float, which says when to pull, and how far from the hero to it the middle is. */
const FISHING_VIEW = { far: 40, towards: 0.6 };
/** At the anvil the metal says when to strike. */
const FORGE_VIEW = { far: 21, towards: 0.62, tilt: 0.66, around: 0.6 };
/** Paces above the ground that the camera looks at. */
const LOOKS_AT = 0.6;
/** Half the width of the area with shadows, from close by and from above. */
export const HOME_SHADOW = 23;
const OVERVIEW_SHADOW = 58;
/** Where the sea fades into the sky, in paces from the camera. Zoomed out it lies further away. */
const FADE = [60, 140] as const;
const OVERVIEW_FADE = [150, 260] as const;

const LAMP_POSTS = VILLAGE_THINGS.filter(({ id }) => id === 'lampPost');
/** Paces from a lamp post to the hero, for its light to reach them. */
const LAMP_REACH = 7;
/** The many small lights of the village shine as one over its square, and along the roads there are lamps. */
const villageLight = (hero: Vec2): Vec2 | null => {
  const away = distance(hero, SQUARE);
  if (away > VILLAGE.keeps) return null;
  return away < PAVED + 3 ? SQUARE : (LAMP_POSTS.find((post) => distance(post, hero) < LAMP_REACH) ?? null);
};

/** The camera from above, the time of day, and the one real lamp. */
export class HomeCamera implements View, GroundPointer {
  private readonly stage: Stage;
  private readonly ghost: GhostView;
  private readonly pieces: PiecesView;
  private readonly view = {
    x: 0,
    z: 0,
    yaw: HOME_YAW,
    tilt: 0.82,
    far: 53,
    up: 0.6,
    ahead: 0,
    fov: HOME_FOV,
    out: 0,
  };
  private readonly goal = { ...this.view };
  /** After Play the camera comes down slowly for a moment. */
  private swoop = 0;
  private wasTitle: boolean;
  private readonly title: TitleView;
  /** 1 on the title screen, which always shows the evening. Then it glides to the real hour. */
  private evening: number;
  /** The part of the day that a scene shows. */
  private hour: number | null = null;
  /** The shot that shows, for how long, and where the camera came from. */
  private shot: { of: Shot; age: number; from: Pose & Vec2 } | null = null;
  private lights: (() => void)[] = [];
  /** What the hero sees on a hunt. */
  readonly eyes: Eyes;

  constructor(stage: Stage, ghost: GhostView, pieces: PiecesView) {
    this.stage = stage;
    this.ghost = ghost;
    this.pieces = pieces;
    this.eyes = new Eyes(stage);
    this.wasTitle = !stage.game.home.playing;
    this.evening = this.wasTitle ? 1 : 0;
    // A quick move has a wipe over it, so nobody sees the camera jump.
    stage.on('movedQuickly', ({ to }) =>
      Object.assign(this.view, { x: to.x, z: to.z, up: LOOKS_AT + stage.heightAt(to.x, to.z) }),
    );
    this.title = titleView(TITLE_AT, this.standing());
    this.aim();
    Object.assign(this.view, this.goal);
    this.light();
  }

  /** Everything around the first campfire that the title screen could show. */
  private standing(): Screen[] {
    const { pieces, plants, hero } = this.stage.game.home;
    const things: Screen[] = [{ ...hero.position, what: 'hero' }];
    for (const { x, z, id } of pieces.list)
      if (roleOf(id) !== 'floor' && pieceInfo(id).kind !== 'hung')
        things.push({ x, z, what: roleOf(id) ? 'wall' : 'thing' });
    for (const { x, z, type } of plants.list) if (type !== 'sapling') things.push({ x, z, what: type });
    return things;
  }

  /** Things in the world move along with the finger. */
  drag(dx: number, dy: number): Vec2 {
    const { far, tilt, fov } = this.view;
    const k = (2 * Math.tan((fov * Math.PI) / 360) * far) / window.innerHeight;
    const right = dx * k;
    const down = (dy * k) / Math.sin(tilt);
    return { x: (right + down) * Math.SQRT1_2, z: (down - right) * Math.SQRT1_2 };
  }
  under(x: number, y: number, height = 0): Vec2 {
    const { stage } = this;
    const { camera } = stage;
    const ray = new Vector3((x / window.innerWidth) * 2 - 1, 1 - (y / window.innerHeight) * 2, 0.5);
    ray.unproject(camera).sub(camera.position);
    const { x: eyeX, y: eyeY, z: eyeZ } = camera.position;
    const at = { x: this.view.x, z: this.view.z };
    // Hills are less steep than the look of the camera, so this comes closer with every step.
    for (let i = 0; i < 8; i++) {
      const k = (stage.heightAt(at.x, at.z) + height - eyeY) / ray.y;
      at.x = eyeX + ray.x * k;
      at.z = eyeZ + ray.z * k;
    }
    return at;
  }

  update(): void {
    const { view, goal, stage } = this;
    const title = !stage.game.home.playing;
    const starts = this.wasTitle && !title;
    if (starts) this.swoop = 1.8;
    this.wasTitle = title;
    this.swoop -= frame.delta;
    this.aim();
    const told = this.tell();
    // Who left the game far from home goes on there, without a flight over the sea.
    if (starts && distance(view, goal) > FAR_FROM_HOME)
      Object.assign(view, { x: goal.x, z: goal.z, up: goal.up });
    const k = told ? 1 : smooth(this.swoop > 0 ? 2.6 : 6);
    for (const key of Object.keys(view) as (keyof typeof view)[]) view[key] += (goal[key] - view[key]) * k;
    const { camera } = stage;
    const flat = view.far * Math.cos(view.tilt);
    const x = view.x + Math.sin(view.yaw) * view.ahead;
    const z = view.z + Math.cos(view.yaw) * view.ahead;
    camera.position.set(
      x + Math.sin(view.yaw) * flat,
      view.up + view.far * Math.sin(view.tilt),
      z + Math.cos(view.yaw) * flat,
    );
    camera.lookAt(x, view.up, z);
    if (Math.abs(camera.fov - view.fov) > 1e-3) {
      camera.fov = view.fov;
      camera.updateProjectionMatrix();
    }
    this.eyes.update(camera);
    camera.updateMatrixWorld();
    stage.overview = view.out;
    const [near, end] = [0, 1].map((i) => lerp(FADE[i]!, OVERVIEW_FADE[i]!, view.out));
    stage.land?.fogRange.set(lerp(near!, HAZE[0], stage.eyes), lerp(end!, HAZE[1], stage.eyes));
    this.light();
  }

  // ---------- Scenes ----------

  /** Follows the shots of a scene. Returns whether there is one. */
  private tell(): boolean {
    const { scene, endScene } = useGame.getState();
    const { stage, view } = this;
    const shots: readonly Shot[] | null = scene && SCENES[scene.id];
    const now = shots?.[scene!.shot];
    if (!scene || !shots || !now) {
      if (this.shot) this.afterScene();
      return false;
    }
    if (this.shot?.of !== now) {
      this.shot = { of: now, age: 0, from: now.from ? this.poseOf(now, now.from) : { ...view } };
      if (now.sound) audio.play(now.sound);
      if (now.lights && !this.lights.length) this.lights = this.lightUp();
      if (scene.dark) useGame.setState({ scene: { ...scene, dark: false } });
    }
    const { shot } = this;
    shot.age += frame.delta;
    const { seconds } = now;
    const next = shots[scene.shot + 1];
    if (shot.age >= seconds) {
      if (next) useGame.setState({ scene: { ...scene, shot: scene.shot + 1 } });
      else endScene();
    } else if (next?.from && !scene.dark && shot.age > seconds - FADE_SECONDS)
      useGame.setState({ scene: { ...scene, dark: true } });
    const k = clamp(shot.age / seconds, 0, 1);
    // A shot of its own drifts, and one that goes on from here starts and lands softly.
    const part = calm ? 1 : now.from ? k : ease.inOut(k);
    const to = this.poseOf(now, now.to);
    const { goal } = this;
    for (const key of ['x', 'z', 'yaw', 'tilt', 'far', 'up', 'fov', 'out'] as const)
      goal[key] = lerp(shot.from[key], to[key], part);
    goal.ahead = 0;
    // Things get their simple shapes before the picture is wide, which keeps it within the budget.
    goal.out = lerp(shot.from.out, to.out, Math.min(1, part * 4));
    this.hour = now.hour ? lerp(...now.hour, k) : null;
    stage.overview = goal.out;
    return true;
  }
  private poseOf({ at }: Shot, pose: Pose): Pose & Vec2 {
    const { x, z } = this.placeOf(at);
    const on = { x: x + pose.x, z: z + pose.z };
    return { ...pose, ...on, up: pose.up + this.stage.heightAt(on.x, on.z), yaw: HOME_YAW + pose.yaw };
  }
  private placeOf(id: PlaceId): Vec2 {
    const { greatFires, hero } = this.stage.game.home;
    switch (id) {
      case 'greatfire':
      case 'home':
        return greatFires.of('home');
      case 'golden':
      case 'blossom':
      case 'frost':
        return greatFires.of(id);
      case 'lighthouse':
        return LANDMARK_SPOTS.lighthouse;
      case 'camp':
        return CAMP;
      case 'hero':
        return hero.position;
    }
  }
  /** The camera glides back to the hero, and a night of the story ends in daylight. */
  private afterScene(): void {
    if (this.shot?.of.hour) this.evening = 1;
    // From high up it comes down as fast as after a look around.
    this.swoop = this.shot?.of.to.out ? 0 : 1.8;
    this.shot = null;
    this.hour = null;
    for (const out of this.lights) out();
    this.lights = [];
    this.stage.sparks.object.renderOrder = 0;
  }
  /** Fires that burn far away, through the clouds. */
  private lightUp(): (() => void)[] {
    const { stage } = this;
    stage.sparks.object.renderOrder = 11;
    const { strangers } = stage.game.home;
    const camps = strangers.list.map(({ body }) => body.position);
    const { lighthouse, mill } = LANDMARK_SPOTS;
    return [lighthouse.fire, mill.fire, ...camps].map(({ x, z }) =>
      stage.halo({ x, y: 4, z }, palette.fire, 16, true),
    );
  }
  dispose(): void {
    for (const out of this.lights) out();
  }

  private aim(): void {
    const { goal, stage } = this;
    const { hero, builder, pens, playing } = stage.game.home;
    goal.fov = HOME_FOV;
    goal.out = 0;
    const wide = window.innerWidth > window.innerHeight ? 0.72 : 1;
    if (!playing) {
      const sway = calm ? 0 : Math.sin(frame.time * 0.12) * 0.2;
      const { yaw, tilt } = this.title;
      Object.assign(goal, TITLE_AT, { yaw: yaw + sway, tilt, far: TITLE_FAR, up: 2, ahead: 0 });
    } else if (builder.active) {
      // The piece stands above the menu, not in the middle of the screen.
      // For the bed of a helper it moves back, to show the ground around it.
      const [far, ahead] = [50, 3.4];
      Object.assign(goal, this.ghost.at, { yaw: HOME_YAW, tilt: 0.98, far: far * wide, up: 0, ahead });
    } else if (pens.editing) {
      // The whole pen with the squares around it, above the panel.
      const { squares } = pens.of(pens.editing) ?? { squares: [[pens.editing.x, pens.editing.z] as const] };
      const middle = (side: 0 | 1) => {
        const all = squares.map((square) => square[side]);
        return (Math.min(...all) + Math.max(...all)) / 2;
      };
      const [x, z] = [middle(0), middle(1)];
      const wideness = Math.max(...squares.map((square) => Math.hypot(square[0] - x, square[1] - z)));
      Object.assign(goal, {
        x,
        z,
        yaw: HOME_YAW,
        tilt: 1.02,
        far: (40 + wideness * 4.2) * wide,
        up: 0,
        ahead: 3,
      });
    } else {
      const { now } = stage.game.home.night;
      goal.x = hero.previous.x + (hero.position.x - hero.previous.x) * frame.alpha;
      goal.z = hero.previous.z + (hero.position.z - hero.previous.z) * frame.alpha;
      goal.yaw = HOME_YAW;
      // Closer while the hero sleeps.
      // On the water there is more to look out for.
      const { boat, fishing } = stage.game.home;
      const far = !boat.aboard ? 53 : boat.id === 'raft' ? 66 : 78;
      const { overview } = useGame.getState();
      const out = now ? 0 : (controls.zoom ?? (overview ? 1 : 0));
      goal.out = out;
      goal.fov = lerp(HOME_FOV, OVERVIEW.fov, out);
      goal.tilt = lerp(0.82, OVERVIEW.tilt, out);
      goal.far = lerp(now === 'bed' ? 34 : now ? 42 : far, OVERVIEW.far, out) * wide;
      goal.up = LOOKS_AT;
      goal.ahead = 0;
      if (fishing.phase && !out) {
        goal.x = lerp(goal.x, fishing.float.x, FISHING_VIEW.towards);
        goal.z = lerp(goal.z, fishing.float.z, FISHING_VIEW.towards);
        goal.far = FISHING_VIEW.far * wide;
      }
      const forged = stage.game.home.smithy.watched;
      if (forged && !out) {
        goal.x = lerp(goal.x, forged.x, FORGE_VIEW.towards);
        goal.z = lerp(goal.z, forged.z, FORGE_VIEW.towards);
        goal.far = FORGE_VIEW.far * wide;
        goal.tilt = FORGE_VIEW.tilt;
        // Around to where the face of the hero is, with the metal and the fire in front of it.
        const across = angleDelta(HOME_YAW, headingTo(hero.position, forged));
        if (Math.abs(across) < 1) goal.yaw += across * FORGE_VIEW.around;
      }
    }
    goal.up += stage.heightAt(goal.x, goal.z);
  }

  private light(): void {
    const { stage, view } = this;
    const { hour } = stage.game.player.energy;
    this.evening = stage.game.home.playing ? Math.max(0, this.evening - frame.delta / 2.4) : 1;
    // From the evening back to daylight without passing through the night.
    const k = ease.inOut(this.evening);
    const from = hour > DUSK ? hour : Math.max(hour, 0.42);
    stage.daylight(this.hour ?? (this.evening ? from + (DUSK - from) * k : hour));
    const { look } = stage.game.home.stalk;
    const ahead = stage.eyes * HUNT_SHADOW.ahead;
    stage.lightAt(
      view.x + Math.sin(look) * ahead,
      view.z + Math.cos(look) * ahead,
      lerp(lerp(HOME_SHADOW, OVERVIEW_SHADOW, view.out), HUNT_SHADOW.half, stage.eyes),
    );

    const { lamp, glow, game } = stage;
    const hero = game.home.hero.position;
    const { fire } = game.home.kitchen;
    const near = this.pieces.lampNear(hero);
    const burns = game.home.hearths.isLit(fire) || !game.home.playing;
    const great = game.home.greatFireHere;
    const reach = fire === great ? 16 : 9;
    const at = near?.at ?? (burns && distance(hero, fire) < reach ? fire : villageLight(hero));
    const isGreat = at !== null && (at === great || at === SQUARE);
    const height = isGreat ? 4.4 : near?.spirit ? 3.2 : at === fire ? 1.2 : 1.9;
    if (at && lamp.intensity < 0.3) {
      lamp.position.set(at.x, height + stage.heightAt(at.x, at.z), at.z);
      lamp.distance = isGreat ? 26 : near?.spirit ? 19 : 11;
      const own = at === great && great.id !== 'home' ? palette.greatFire[great.id].glow : palette.pointLight;
      lamp.color.set(near?.spirit ? palette.captains.whisper.glow : own);
    }
    const here = at !== null && Math.hypot(lamp.position.x - at.x, lamp.position.z - at.z) < 0.1;
    const wanted = here
      ? (isGreat ? glow * 46 : near?.spirit ? glow * glow * 24 : glow * 15) *
        (0.94 + 0.06 * Math.sin(frame.time * 10))
      : 0;
    lamp.intensity += (wanted - lamp.intensity) * smooth(5);
  }
}
