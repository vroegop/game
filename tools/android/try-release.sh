#!/usr/bin/env bash
# Starts a release APK on the running emulator, plays for a moment, closes it and checks that the game goes on.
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
# Without the hint about full screen, which would cover the game.
adb shell settings put secure immersive_mode_confirmations confirmed
adb logcat -c
adb shell am start -W -n "$app/$app.MainActivity"

# Prints the middle of a button, if it is on the screen now.
middle() {
  python3 - "$1" <<'PY'
import re, sys
import xml.etree.ElementTree as tree
try:
    nodes = tree.parse('emulator/ui.xml').iter('node')
except (OSError, tree.ParseError):
    sys.exit()
for node in nodes:
    if sys.argv[1] in (node.get('text'), node.get('content-desc')) and node.get('class') == 'android.widget.Button':
        left, top, right, bottom = map(int, re.findall(r'\d+', node.get('bounds')))
        print((left + right) // 2, (top + bottom) // 2)
        break
PY
}
# Waits for a button and prints its middle. The interface is web content, which Android describes for screen readers.
button() {
  local at
  for _ in $(seq 24); do
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
    adb exec-out cat /sdcard/ui.xml >emulator/ui.xml 2>/dev/null || true
    # The home screen of a slow emulator may stop answering, and its message covers the game.
    if grep -q "Launcher isn't responding" emulator/ui.xml; then
      adb shell input tap $(middle 'Close app')
      sleep 2
      continue
    fi
    at=$(middle "$1")
    [ -n "$at" ] && { echo "$at"; return; }
    sleep 4
  done
  picture missing
  adb logcat -d >emulator/log.txt
  echo "::error::No button '$1' on the screen" >&2
  {
    echo "::warning::uiautomator: $(adb shell uiautomator dump /sdcard/ui.xml 2>&1 | tr '\n' ' ')"
    echo "::warning::texts: $(grep -oE '(text|content-desc|class)="[^"]+"' emulator/ui.xml | sort | uniq -c | tr '\n' ' ' | cut -c1-1500)"
    echo "::warning::log: $(grep -iE 'chromium|capacitor|AndroidRuntime|WebGL' emulator/log.txt | tail -15 | cut -c1-240 | tr '\n' '|')"
    convert emulator/missing.png -resize 150x -quality 35 emulator/small.jpg || ffmpeg -loglevel error -y -i emulator/missing.png -vf scale=150:-1 -q:v 14 emulator/small.jpg || true
    [ -f emulator/small.jpg ] && base64 -w 3000 emulator/small.jpg | sed 's/^/::warning::jpg /' || true
  } >&2
  return 1
}

play=$(button Play)
picture 1-title
adb shell input tap $play
sleep 15
picture 2-first-moment
size=$(adb shell wm size | sed -n 's/.*: //p' | tail -1 | tr -d '\r')
width=${size%x*}
height=${size#*x}
adb shell input swipe $((width / 2)) $((height * 60 / 100)) $((width / 2)) $((height * 75 / 100)) 2500
sleep 3
picture 3-after-walking

# Away and back. "Continue" only shows when the game was saved, so the plugins work in the shrunk build too.
adb shell input keyevent KEYCODE_HOME
sleep 3
adb shell am force-stop "$app"
adb shell am start -W -n "$app/$app.MainActivity"
button Continue >/dev/null
picture 4-opened-again
echo "::notice::The release build starts, saves and continues"

adb logcat -d >emulator/log.txt
running || { echo "::error::The app is not running any more"; exit 1; }
if grep -E 'FATAL EXCEPTION|Capacitor/Console.*E |plugin is not implemented' emulator/log.txt; then
  echo '::error::The app reported errors, see the log'
  exit 1
fi
