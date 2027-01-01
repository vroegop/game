import {
  AnimationMixer,
  DirectionalLight,
  Group,
  HemisphereLight,
  type Object3D,
  PerspectiveCamera,
  Scene,
  type WebGLRenderer,
} from 'three';
import { controls } from '../../app/controls';
import { overlay } from '../../app/overlay';
import { dressed, undress } from '../craft/outfit';
import type { Stage, View } from '../engine/stage';
import { palette } from '../palette';

/** How fast the hero turns by themselves until a finger does it, in radians a second. */
const TURNS = 0.35;
const LONGEST_FRAME = 0.1;

/**
 * The hero on the page with the gear, in what they wear. It is drawn with the canvas of the world, just before
 * the world itself, and copied to the page. So it needs no second canvas on the graphics card.
 */
export class WardrobeView implements View {
  private readonly stage: Stage;
  private readonly gl: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(22, 1, 1, 30);
  private readonly turntable = new Group();
  private skin: Object3D | null = null;
  private mixer: AnimationMixer | null = null;
  private dressedFor = -1;
  private last = 0;

  constructor(stage: Stage, gl: WebGLRenderer) {
    this.stage = stage;
    this.gl = gl;
    const { light, shade, sun, rim } = palette.wardrobe;
    const key = new DirectionalLight(sun, 2.1);
    key.position.set(2.5, 4, 5);
    const back = new DirectionalLight(rim, 1.4);
    back.position.set(-3, 3, -4);
    this.scene.add(this.turntable, new HemisphereLight(light, shade, 2.1), key, back);
    this.camera.position.set(0, 1.85, 8);
    this.camera.lookAt(0, 1.3, 0);
  }

  update(): void {
    const page = overlay.get('wardrobe');
    if (!(page instanceof HTMLCanvasElement)) return void this.close();
    const time = performance.now() / 1000;
    const passed = Math.min(LONGEST_FRAME, time - this.last);
    this.last = time;
    this.getDressed();
    controls.turntable ??= 0.35;
    if (!controls.turning) controls.turntable += passed * TURNS;
    this.turntable.rotation.y = controls.turntable;
    this.mixer!.update(passed);
    this.draw(page);
  }
  dispose(): void {
    this.close();
  }

  private getDressed(): void {
    const { models, game } = this.stage;
    const { items } = game.player;
    if (this.skin && this.dressedFor === items.version) return;
    const at = this.mixer?.time ?? 0;
    this.close(false);
    this.dressedFor = items.version;
    this.skin = dressed(models, game.player);
    this.turntable.add(this.skin);
    this.mixer = new AnimationMixer(this.skin);
    this.mixer.clipAction(models.clip('idle')).play();
    this.mixer.setTime(at);
  }
  /** Nothing is kept while nobody looks. */
  private close(forgets = true): void {
    if (!this.skin) return;
    this.skin.removeFromParent();
    undress(this.skin);
    this.skin = null;
    this.mixer = null;
    if (forgets) controls.turntable = null;
  }
  private draw(page: HTMLCanvasElement): void {
    const { gl, camera } = this;
    const ratio = gl.getPixelRatio();
    const [wide, high] = [page.clientWidth, page.clientHeight];
    const [w, h] = [Math.round(wide * ratio), Math.round(high * ratio)];
    if (!w || !h) return;
    if (page.width !== w || page.height !== h) Object.assign(page, { width: w, height: h });
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    gl.setViewport(0, 0, w / ratio, h / ratio);
    gl.render(this.scene, camera);
    gl.setViewport(0, 0, gl.domElement.width / ratio, gl.domElement.height / ratio);
    const ink = page.getContext('2d')!;
    ink.clearRect(0, 0, w, h);
    ink.drawImage(gl.domElement, 0, gl.domElement.height - h, w, h, 0, 0, w, h);
  }
}
