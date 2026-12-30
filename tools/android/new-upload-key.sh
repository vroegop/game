#!/usr/bin/env bash
# Makes the key that signs uploads to Google Play, and gives it to GitHub as two secrets.
# Run it once, on your own computer. The key stays outside the repository.
set -euo pipefail
repo=vroegop/game
file=${1:-$HOME/keys/$(basename "$repo")-upload.p12}
[ -e "$file" ] && { echo "$file exists already. Keep using it."; exit 1; }
command -v keytool >/dev/null || { echo 'keytool is missing. It comes with every JDK.'; exit 1; }
command -v gh >/dev/null || { echo 'gh is missing: https://cli.github.com'; exit 1; }
gh auth status >/dev/null || exit 1

umask 077
mkdir -p "$(dirname "$file")"
PASSWORD=$(openssl rand -hex 24)
export PASSWORD
keytool -genkeypair -keystore "$file" -storetype PKCS12 -storepass:env PASSWORD -alias upload \
  -keyalg RSA -keysize 4096 -validity 10950 -dname 'CN=Upload key'
base64 <"$file" | tr -d '\n' | gh secret set ANDROID_KEYSTORE_BASE64 --repo "$repo"
printf %s "$PASSWORD" | gh secret set ANDROID_KEYSTORE_PASSWORD --repo "$repo"

echo
echo "The key is in $file. Put a copy and this password in your password manager:"
echo "  $PASSWORD"
