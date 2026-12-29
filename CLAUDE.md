# Working on this repository

Mobile-first 3D game with KayKit assets. Web first, then Android through Capacitor. Portrait, touch.
README.md has the commands. Run `npm run check` before every commit, and `npm run e2e` after a change to
rendering, UI or startup.

## Rules

- **Logic stays in `src/core`.** Plain state, commands in, events out. No React, Three.js, DOM, `Date.now`
  or `Math.random`. ESLint and `tsconfig.core.json` enforce this. Put tests next to the code.
- **Rendering reads the simulation and never changes it.** Interpolate between fixed steps, as `Hero.tsx` does.
- **No React state per frame.** Mutate refs in `useFrame`. React state is for things that change on user action.
- **Never commit KayKit source files.** Use the asset pipeline. Do not edit `src/assets/generated.ts` by hand.
- **Save format changes** need a higher `SAVE_VERSION` and a migration. Never edit a shipped migration.
- **All buttons use `ui/Button`**, so every tap has sound, vibration and movement. Touch targets are at least 44 px.
- **Colors come from** `styles/tokens.css` (UI) and `render/palette.ts` (3D). Do not add loose hex values.
- Things that repeat use `<Props>`, which instances them. Avoid allocating objects inside `useFrame`.

## Budgets

For a mid-range Android phone at 60 fps: under 80 draw calls, under 150k triangles including the shadow pass,
one shadow-casting light, and at most one point light. Check with `?debug`. The demo uses about 35 calls and 55k.

## Add a screen

Add it to `app/screens.ts` and `screens/ScreenLayer.tsx`. Screens that share a `world` glide between camera
poses. A new world goes in `render/worlds.tsx` and gets a wipe with loading for free.

## Art direction

Toy diorama at dusk. A narrow 32° lens, warm key light, cool rim light, violet shadows, one glowing warm
focus per scene. Chunky cream and gold UI on dark plum, Lilita One for display and Nunito for text. Motion
overshoots a little and settles fast.

## Decisions

| Decision                                              | Reason                                                                                                  |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| TypeScript, React, React Three Fiber, Vite, Capacitor | Randy knows React, and one codebase serves web and Android.                                             |
| No drei                                               | The few helpers needed are small, and owning them keeps the bundle and upgrades simple.                 |
| TypeScript 6, not 7                                   | typescript-eslint does not support 7 yet.                                                               |
| Fixed 60 Hz simulation                                | Same game on 60, 90 and 120 Hz screens, and tests need no timers.                                       |
| Own gesture recognizer and tap targets                | Tells a tap from a drag, and generous capsules are easier to hit than exact meshes.                     |
| Characters merged to one mesh                         | One draw call instead of 6 to 13, doubled by shadows. Swappable gear will need a merge per part.        |
| Shared animation file per rig                         | All 53 medium characters use the same skeleton, so a clip ships once.                                   |
| Lambert instead of PBR materials                      | KayKit surfaces are matte, so it looks the same and costs less.                                         |
| Resolution adapts to frame time                       | Holds the frame rate on slow phones without a device list.                                              |
| Capacitor Preferences for saves                       | Android may clear WebView storage. A large world will need a file or database behind `KeyValueStorage`. |
| Synthesized sounds                                    | KayKit has no audio. Cues have names, so recordings can replace them without touching callers.          |
| `com.vroegop.ember` and "Ember" are placeholders      | The app ID is permanent after the first Play Store upload.                                              |
