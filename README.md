# Campfire Isles

A mobile-first 3D game built with the KayKit collection. Web first, Android after that. Gather wood and ore on
your own island, build a home that brings helpers, forge better tools, and go through the gate to the Wildlands
to fight three captains for gems, trophies and rare parts that nothing else can make.

**Play it:** https://vroegop.github.io/game/ always has the latest `main` that passed all checks.

| Title                                   | Your island                          | Building                              | The Wildlands                                |
| --------------------------------------- | ------------------------------------ | ------------------------------------- | -------------------------------------------- |
| ![Title screen](docs/images/title.webp) | ![The island](docs/images/home.webp) | ![Build mode](docs/images/build.webp) | ![The Wildlands](docs/images/wildlands.webp) |

## Run it

You need Node 24 or newer. The optimized models are in the repository, so the KayKit zip is not needed.

```sh
npm install
npm run dev        # prints a URL for your phone too, on the same Wi-Fi
```

Walk with a thumb anywhere on the screen, or with WASD or the arrow keys. Stand still near something to work
on it. While fishing, press the button when the ring is on the gold. In the Wildlands the left half walks, and a tap on the right half or the space bar strikes. Q takes the other weapon.

Add `?debug` to the URL for frame rate, draw calls and render resolution. This also works in a
production build on a real phone. It also puts the running game on `window.__game`.

| Command                | What it does                                                  |
| ---------------------- | ------------------------------------------------------------- |
| `npm run check`        | Lint, type check, unit tests and production build             |
| `npm test`             | Unit tests                                                    |
| `npm run e2e`          | Browser tests at phone size, against the last `npm run build` |
| `npm run format`       | Format all files                                              |
| `npm run android:sync` | Build the web app and copy it into `android/`                 |
| `npm run android:open` | Open the project in Android Studio                            |

The browser tests need Chromium once: `npx playwright install chromium`. An Android build needs JDK 21
and the Android SDK. CI also builds a debug APK, which you can download from the run. [docs/RELEASE.md](docs/RELEASE.md)
tells how a release gets to Google Play.

## Add an asset

1. Put the KayKit zip in the repository root. Git ignores it.
2. Run `npm run assets:extract`. This fills `.assets-src/`, which git also ignores.
3. Find a model with `npm run assets:sheet -- "Forest.*Tree_5" sheet.png`. It renders every match to one image.
4. Name it in `tools/assets/manifest.ts` and run `npm run assets:build`.

If the interface shows it too, add it to `src/assets/pictures.ts` and to `tools/pictures/pictures-page.ts`, and
run `npm run assets:pictures`. Pictures are drawn from the game's own models.

Models made in code are in `src/render/craft`. `npm run assets:craft -- "fish" sheet.png` renders every match to one image, with its triangles.

The build merges, compresses and copies only the listed models, then generates typed IDs. A wrong asset
or animation name is a compile error. See [docs/ASSETS.md](docs/ASSETS.md) for what the collection holds.

## Where things are

```
src/core/       Game logic. Plain TypeScript: no React, Three.js or browser. All unit tests are here.
  data/         Every number and name the game is tuned with
  rules/        Small pure rules: storage, building grid, paths, skills, waves
  home/ wild/   The two simulations. game.ts holds them together with the player
src/render/     Draws the simulation with Three.js
  engine/       Stage, light, water, particles, characters, many copies of one model
  craft/        Models made in code: walls, roofs, tools, the gate
  home/ wild/   The views of each world
src/screens/    One component per screen, and the sheets
src/ui/         Buttons, pictures and other shared UI
src/app/        Store, startup and feedback, which connect the layers
src/platform/   Storage, sound, vibration, touch and app lifecycle
tools/          The asset pipeline and the picture maker
e2e/            Browser tests at phone size
android/        The Capacitor Android project
```

[CLAUDE.md](CLAUDE.md) has the conventions and decisions, and [docs/ROADMAP.md](docs/ROADMAP.md) the next steps.

## Credits

3D models by [Kay Lousberg](https://www.kaylousberg.com), CC0. Cows by [Quaternius](https://quaternius.com), CC0. Fonts: Lilita One and Nunito, SIL Open Font License.
