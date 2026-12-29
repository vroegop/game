# Ember (working title)

A mobile-first 3D game built with the KayKit collection. Web first, Android after that. This repository
holds the foundation: a technical base and a small demo scene that sets the visual quality bar.

| Title                                   | Camp                                 | Settings                               |
| --------------------------------------- | ------------------------------------ | -------------------------------------- |
| ![Title screen](docs/images/title.webp) | ![Camp scene](docs/images/camp.webp) | ![Settings](docs/images/settings.webp) |

## Run it

You need Node 24 or newer. The optimized models are in the repository, so the KayKit zip is not needed.

```sh
npm install
npm run dev        # prints a URL for your phone too, on the same Wi-Fi
```

Add `?debug` to the URL for frame rate, draw calls and render resolution. This also works in a
production build on a real phone.

| Command                | What it does                                                  |
| ---------------------- | ------------------------------------------------------------- |
| `npm run check`        | Lint, type check, unit tests and production build             |
| `npm test`             | Unit tests                                                    |
| `npm run e2e`          | Browser tests at phone size, against the last `npm run build` |
| `npm run format`       | Format all files                                              |
| `npm run android:sync` | Build the web app and copy it into `android/`                 |
| `npm run android:open` | Open the project in Android Studio                            |

The browser tests need Chromium once: `npx playwright install chromium`. An Android build needs JDK 21
and the Android SDK. CI also builds a debug APK, which you can download from the run.

## Add an asset

1. Put the KayKit zip in the repository root. Git ignores it.
2. Run `npm run assets:extract`. This fills `.assets-src/`, which git also ignores.
3. Find a model with `npm run assets:sheet -- "Forest.*Tree_5" sheet.png`. It renders every match to one image.
4. Name it in `tools/assets/manifest.ts` and run `npm run assets:build`.

The build merges, compresses and copies only the listed models, then generates typed IDs. A wrong asset
or animation name is a compile error. See [docs/ASSETS.md](docs/ASSETS.md) for what the collection holds.

## Where things are

```
src/core/       Game logic. Plain TypeScript: no React, Three.js or browser. All unit tests are here.
src/platform/   Storage, sound, vibration, touch and app lifecycle
src/render/     The 3D worlds, in React Three Fiber
src/ui/         Buttons, sheets and other shared UI
src/screens/    One component per screen
src/app/        Store and startup, which connect the layers
tools/assets/   The asset pipeline
android/        The Capacitor Android project
```

[CLAUDE.md](CLAUDE.md) has the conventions and decisions, and [docs/ROADMAP.md](docs/ROADMAP.md) the next steps.

## Credits

3D models by [Kay Lousberg](https://www.kaylousberg.com), CC0. Fonts: Lilita One and Nunito, SIL Open Font License.
