import { WIND } from '../data';
import { angleDelta, clamp } from '../math';
import type { HomeSim } from './home';

/**
 * For tests: a hand at the helm that sails a course with the thumb, as a player does. Too close to the wind it
 * keeps as close as a boat can, on the side where the course lies.
 */
export function pilot({ boat, wind, input }: HomeSim, wanted: number): void {
  const now = boat.body.heading;
  const off = angleDelta(wind.eye, wanted);
  const closest = WIND.closest + 0.08;
  const side = (Math.abs(off) > 0.18 ? off : angleDelta(wind.eye, now)) < 0 ? -1 : 1;
  const course = boat.landing || Math.abs(off) >= closest ? wanted : wind.eye + side * closest;
  const turn = angleDelta(now, course);
  input.across = Math.abs(turn) < 0.04 ? 0 : clamp(-turn * 2.5, -1, 1);
  input.up = boat.sail < 2 ? 1 : 0;
  input.amount = 1;
}
export function letGo({ input }: HomeSim): void {
  input.amount = input.across = input.up = 0;
}
/** Lets go, takes in the sail and waits for nothing. */
export function stopBoat(home: HomeSim): void {
  letGo(home);
  home.boat.trim(0);
}

/** For tests: whoever strikes at the anvil until the work is done, each time while the metal is gold or else too early. */
export function hammer(home: HomeSim, run: (seconds: number) => unknown, good = true): void {
  for (let i = 0; i < 3000 && home.smithy.hot; i++) {
    const { hot } = home.smithy;
    if (!good || hot.isGold) home.smithy.tap();
    run(1 / 60);
  }
}
