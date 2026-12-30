# Release on Google Play

## Before the first upload

- Set the final name and app ID. **The ID can never change after the first upload.** They are in `capacitor.config.ts`,
  `android/app/build.gradle` (twice), `res/values/strings.xml`, the package of `MainActivity.java`, `index.html`,
  `public/manifest.webmanifest`, `public/privacy.html` and the title screen.
- Make the upload key once, on your own computer: `tools/android/new-upload-key.sh`. It needs a JDK and `gh`. It puts the
  key in `~/keys` and gives it to GitHub as the secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD`.
  Keys and passwords never go into the repository, which is public.

Google keeps the key that signs what players install (Play App Signing). The upload key only proves that an upload is
ours, so Google can replace it if it is ever lost.

## Every release

1. Raise `version` in `package.json`. This is the version that players see.
2. After the merge, open **Actions**, **Android release**, **Run workflow** on `main`.
3. Download `google-play-<number>` from the run and unzip it. Upload `app-release.aab` in the Play Console.

The workflow builds the release, starts it on an emulator, and only then signs it. The version code is the number of the
run, because Google refuses a code it has seen before. For another upload, start a new run instead of repeating an old
one. The pictures and the log of the emulator are in the run as `emulator`.

## Store page

`npm run store:pictures` plays the game and puts the icon, the banner and the phone pictures in `.store/`, in the sizes
that Google asks for. Run it again after a change that players see. One name draws one picture again, such as
`npm run store:pictures -- fishing`.

## Privacy

`public/privacy.html` is the policy that Google Play links to. The game sends nothing anywhere. Whoever adds crash
reporting, cloud saves, ads or purchases also changes that page and the Data safety form in the Play Console.
