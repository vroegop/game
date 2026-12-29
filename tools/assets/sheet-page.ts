/** Browser side of the contact sheet. Runs in headless Chromium, started by sheet.ts. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface SheetOptions {
  urls: string[];
  labels: string[];
  columns: number;
  cell: number;
  rigUrl?: string;
  clip?: string;
}

async function renderSheet(o: SheetOptions): Promise<void> {
  const rows = Math.ceil(o.urls.length / o.columns);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(o.columns * o.cell, rows * o.cell);
  renderer.setScissorTest(true);
  document.body.append(renderer.domElement);
  const loader = new GLTFLoader();
  const rig = o.rigUrl ? await loader.loadAsync(o.rigUrl) : undefined;
  const clip = rig?.animations.find((a) => a.name === o.clip);

  for (const [i, url] of o.urls.entries()) {
    const { scene: model } = await loader.loadAsync(url);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2b1f45');
    scene.add(new THREE.HemisphereLight('#cfd4ff', '#6b4a5e', 2.2), model);
    const sun = new THREE.DirectionalLight('#fff0d8', 2.6);
    sun.position.set(2, 4, 4);
    scene.add(sun);
    if (clip) {
      const mixer = new THREE.AnimationMixer(model);
      mixer.clipAction(clip).play();
      mixer.setTime(clip.duration * 0.4);
    }
    model.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(model, true);
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getSize(new THREE.Vector3()).length() / 2;
    const camera = new THREE.PerspectiveCamera(25, 1, 0.01, 1000);
    camera.position.copy(center).add(new THREE.Vector3(0.45, 0.35, 1).setLength(radius / Math.sin(0.2)));
    camera.lookAt(center);
    const x = (i % o.columns) * o.cell;
    const y = (rows - 1 - Math.floor(i / o.columns)) * o.cell;
    renderer.setViewport(x, y, o.cell, o.cell);
    renderer.setScissor(x, y, o.cell, o.cell);
    renderer.render(scene, camera);
    const label = document.createElement('div');
    label.textContent = o.labels[i] ?? '';
    label.style.cssText = `position:absolute;left:${x}px;top:${(Math.floor(i / o.columns) + 1) * o.cell - 18}px;width:${o.cell}px;text-align:center;font:11px sans-serif;color:#fff4dc`;
    document.body.append(label);
  }
}

Object.assign(window, { renderSheet });
