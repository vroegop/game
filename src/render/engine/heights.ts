/** How high the ground is that everything stands on: hills above, and floors that go down below. */
export interface Heights {
  /** Goes up when the ground changes. */
  readonly version: number;
  height(x: number, z: number): number;
  /** How steep it is there, along x and along z. */
  slope(x: number, z: number): readonly [number, number];
  /** How far something this wide sinks in, so that none of it hangs in the air. */
  footing(x: number, z: number, r: number): number;
}
