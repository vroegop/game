import { Capacitor } from '@capacitor/core';
import { create } from 'zustand';
import { dungeonInfo, regionInfo } from '../core/data';
import { debugInfo } from './debug';
import { browserOf, deviceOf, type ReportKind } from './reportText';
import { ui } from './scale';
import { useGame } from './store';

/** Kept while the game is open, so a tap beside the sheet loses no words. */
export const useDraft = create<{ kind: ReportKind; words: string }>(() => ({ kind: 'broken', words: '' }));

const FAULTS = 3;
const FAULT_LENGTH = 160;
const faults: string[] = [];

/** Keeps the last errors for a report. They go nowhere until a player shares one. */
export function rememberFaults(): void {
  const remember = (reason: unknown) => {
    const text = (reason instanceof Error ? `${reason.name}: ${reason.message}` : String(reason)).slice(
      0,
      FAULT_LENGTH,
    );
    if (faults.includes(text)) return;
    faults.push(text);
    if (faults.length > FAULTS) faults.shift();
  };
  window.addEventListener('error', (e) => remember(e.error ?? e.message));
  window.addEventListener('unhandledrejection', (e) => remember(e.reason));
}

/** What helps to find a fault. The player can read it before it goes anywhere. */
export function reportDetails(): string[] {
  const { settings } = useGame.getState();
  const { userAgent } = navigator;
  const { innerWidth, innerHeight } = window;
  return [
    `Version ${__APP_VERSION__}, ${Capacitor.isNativePlatform() ? 'Android app' : 'web'}`,
    `${deviceOf(userAgent)}, ${browserOf(userAgent)}`,
    `Screen ${innerWidth} x ${innerHeight}, interface ${Math.round(ui.scale * 100)}%`,
    `Graphics ${settings.quality}, ${debugInfo.fps} fps, sharpness ${debugInfo.pixelRatio}${debugInfo.light ? ', drawing less' : ''}`,
    whereabouts(),
    ...faults.map((fault) => `Error: ${fault}`),
  ];
}

function whereabouts(): string {
  const { game, screen } = useGame.getState();
  const { player, home, trip } = game;
  const day = `day ${player.energy.nights + 1}, quest "${player.quests.current.text}"`;
  if (trip) return `${dungeonInfo(trip.id).name}, room ${trip.onTheWay} of ${trip.rooms}, ${day}`;
  if (screen.current === 'title') return `Title, ${day}`;
  const { x, z } = home.hero.position;
  return `${regionInfo(home.explorer.region).name} at ${Math.round(x)}, ${Math.round(z)}, ${day}`;
}
