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

# Only an emulator allows this. It lets the script look at the saved game.
# Right after the start it may not answer yet.
for attempt in 1 2 3 4 5; do
  adb wait-for-device
  adb root && break
  [ "$attempt" -lt 5 ] || exit 1
  sleep 3
done
adb wait-for-device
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
  give_up "No button '$1' on the screen" >&2
  return 1
}
# Says what is on the screen. The annotations of a run can be read without downloading anything.
give_up() {
  picture missing
  adb logcat -d >emulator/log.txt
  echo "::error::$1"
  echo "::warning::On the screen: $(grep -oE '(text|content-desc)="[^"]+"' emulator/ui.xml | sort -u | tr '\n' ' ' | cut -c1-1500)"
  echo "::warning::Log: $(grep -iE 'chromium|capacitor|FATAL' emulator/log.txt | tail -12 | cut -c1-240 | tr '\n' '|')"
  echo "::warning::Files: $(adb shell ls -l "/data/data/$app/shared_prefs" 2>&1 | tr '\n' '|')"
}

play=$(button Play)
picture 1-title
# The first tap may come while a slow emulator is still busy.
for _ in $(seq 6); do
  adb shell input tap $play
  sleep 8
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 || true
  adb exec-out cat /sdcard/ui.xml >emulator/ui.xml
  [ -z "$(middle Play)" ] && break
done
picture 2-first-moment
size=$(adb shell wm size | sed -n 's/.*: //p' | tail -1 | tr -d '\r')
width=${size%x*}
height=${size#*x}
adb shell input swipe $((width / 2)) $((height * 60 / 100)) $((width / 2)) $((height * 75 / 100)) 2500
sleep 3
picture 3-after-walking

# Away and back. The game saves when it goes away, through a plugin that the shrunk build must not break.
adb shell input keyevent KEYCODE_HOME
for _ in $(seq 20); do
  adb shell cat "/data/data/$app/shared_prefs/CapacitorStorage.xml" 2>/dev/null | grep -q savedAt && saved=yes && break
  sleep 3
done
[ -n "${saved:-}" ] || { give_up 'The game was not saved'; exit 1; }
adb shell am force-stop "$app"
adb shell am start -W -n "$app/$app.MainActivity"
button Continue >/dev/null
picture 4-opened-again
echo "::notice::The release build starts, saves and continues"

adb logcat -d >emulator/log.txt
running || { echo "::error::The app is not running any more"; exit 1; }
# Android names the app on the line below a crash. The tool that reads the screen can crash too, and that says nothing.
crashed() { grep -A2 'FATAL EXCEPTION' emulator/log.txt | grep -F "Process: $app"; }
if crashed || grep -E 'Capacitor/Console.*E |plugin is not implemented' emulator/log.txt; then
  echo '::error::The app reported errors, see the log'
  exit 1
fi
