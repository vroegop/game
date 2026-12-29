/**
 * Screen flow as a pure state machine. A change between screens that share a 3D world is a camera
 * move ("glide"). A change of world is hidden behind a wipe, which waits until the new world is ready.
 */
export type Phase = 'idle' | 'covering' | 'loading' | 'revealing';

export interface ScreenDef<World extends string> {
  world: World;
  /** Where the back button leads. Without it, back leaves the app. */
  back?: string;
}

export interface ScreenState<Id extends string> {
  current: Id;
  next: Id | null;
  phase: Phase;
}

export type ScreenAction<Id extends string> =
  { type: 'go'; to: Id } | { type: 'again' } | { type: 'covered' } | { type: 'ready' } | { type: 'revealed' };

export function initialScreen<Id extends string>(id: Id): ScreenState<Id> {
  return { current: id, next: null, phase: 'loading' };
}

export function screenReducer<Id extends string>(
  defs: Record<Id, ScreenDef<string>>,
  state: ScreenState<Id>,
  action: ScreenAction<Id>,
): ScreenState<Id> {
  switch (action.type) {
    case 'go':
      // Ignoring input during a wipe also swallows double taps on a menu button.
      if (state.phase !== 'idle' || action.to === state.current) return state;
      if (defs[action.to].world === defs[state.current].world) return { ...state, current: action.to };
      return { ...state, next: action.to, phase: 'covering' };
    case 'again':
      // The same screen from the start, such as another trip.
      return state.phase === 'idle' ? { ...state, next: state.current, phase: 'covering' } : state;
    case 'covered':
      if (state.phase !== 'covering' || state.next === null) return state;
      return { current: state.next, next: null, phase: 'loading' };
    case 'ready':
      return state.phase === 'loading' ? { ...state, phase: 'revealing' } : state;
    case 'revealed':
      return state.phase === 'revealing' ? { ...state, phase: 'idle' } : state;
  }
}
