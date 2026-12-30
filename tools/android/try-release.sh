#!/usr/bin/env bash
# Starts a release APK on the running emulator, plays for a moment, and fails when it crashes.
# Used by .github/workflows/android-release.yml. The pictures and the log end up in emulator/.
set -euo pipefail
unsigned=$1
app=$(sed -n "s/.*appId: '\(.*\)'.*/\1/p" capacitor.config.ts)
tools=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 | sort -V | tail -1)
mkdir -p emulator
work=$(mktemp -d)

# A key for this run only. It has nothing to do with the upload key.
keytool -genkeypair -keystore "$work/try.jks" -storepass throwaway -alias try -keyalg RSA -dname CN=try 2>/dev/null
"$tools/zipalign" -f 4 "$unsigned" "$work/app.apk"
"$tools/apksigner" sign --ks "$work/try.jks" --ks-pass pass:throwaway "$work/app.apk"

picture() { adb exec-out screencap -p >"emulator/$1.png"; }
running() { adb shell pidof "$app" >/dev/null; }

adb install "$work/app.apk"
adb logcat -c
adb shell am start -W -n "$app/$app.MainActivity"
sleep 45
picture 1-title
# "Play" is in the lower middle on every phone.
size=$(adb shell wm size | sed -n 's/.*: //p' | tail -1 | tr -d '\r')
width=${size%x*}
height=${size#*x}
adb shell input tap $((width / 2)) $((height * 82 / 100))
sleep 20
picture 2-first-moment
adb shell input swipe $((width / 2)) $((height * 60 / 100)) $((width / 2)) $((height * 75 / 100)) 2500
sleep 3
picture 3-after-walking

# Away and back, which also saves through the Preferences plugin.
adb shell input keyevent KEYCODE_HOME
sleep 3
adb shell am force-stop "$app"
adb shell am start -W -n "$app/$app.MainActivity"
sleep 30
picture 4-opened-again

adb logcat -d >emulator/log.txt
running || { echo "::error::The app is not running any more"; exit 1; }
if grep -E 'FATAL EXCEPTION|Capacitor/Console.*E |plugin is not implemented' emulator/log.txt; then
  echo '::error::The app reported errors, see the log'
  exit 1
fi
