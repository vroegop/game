import { CanvasTexture, SRGBColorSpace } from 'three';
import { palette } from './palette';

function draw(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** Dusk gradient. As scene.background it fills the screen, whatever the camera does. */
export const skyTexture = () =>
  draw(4, 512, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 512);
    g.addColorStop(0, palette.skyTop);
    g.addColorStop(0.42, palette.skyMiddle);
    g.addColorStop(0.72, palette.skyLow);
    g.addColorStop(1, palette.skyHorizon);
    c.fillStyle = g;
    c.fillRect(0, 0, 4, 512);
  });

/** Soft white dot for glows and particles. Tinted by the material. */
export const glowTexture = () =>
  draw(64, 64, (c) => {
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  });

/** Four-pointed star, the same shape as the spark icon in the UI. */
export const starTexture = () =>
  draw(64, 64, (c) => {
    c.fillStyle = '#fff';
    c.beginPath();
    c.moveTo(32, 1);
    c.quadraticCurveTo(36, 28, 63, 32);
    c.quadraticCurveTo(36, 36, 32, 63);
    c.quadraticCurveTo(28, 36, 1, 32);
    c.quadraticCurveTo(28, 28, 32, 1);
    c.fill();
  });
