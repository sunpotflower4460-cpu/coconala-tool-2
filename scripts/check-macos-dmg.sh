#!/usr/bin/env bash
set -euo pipefail

dmg=$1
root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
mount_point="$work/mount"
mounted=0
pid=

cleanup() {
  if [[ -n $pid ]]; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
  if [[ $mounted == 1 ]] && ! hdiutil detach "$mount_point"; then
    return
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT

hdiutil verify "$dmg"
mkdir "$mount_point"
hdiutil attach -readonly -nobrowse -mountpoint "$mount_point" "$dmg"
mounted=1
[[ $(readlink "$mount_point/Applications") == /Applications ]]
app="$work/mitsumori-desk.app"
ditto "$mount_point/mitsumori-desk.app" "$app"
hdiutil detach "$mount_point"
mounted=0

plist="$app/Contents/Info.plist"
read_plist() {
  /usr/libexec/PlistBuddy -c "Print $1" "$plist"
}
identifier=$(read_plist CFBundleIdentifier)
[[ $identifier == com.mitsumoridesk.desktop ]]
[[ $(read_plist CFBundleShortVersionString) == "$(node -p 'require(process.argv[1]).version' "$root/package.json")" ]]
binary="$app/Contents/MacOS/$(read_plist CFBundleExecutable)"
lipo "$binary" -verify_arch arm64 x86_64
echo "Installer contains a universal macOS app with the expected identifier and version"

db_dir="$HOME/Library/Application Support/$identifier"
if [[ -e $db_dir/mitsumori-desk.db ]]; then
  echo "Use a fresh macOS test account for the startup check" >&2
  exit 1
fi
"$binary" >"$work/app.log" 2>&1 &
pid=$!
if ! bash "$root/scripts/check-startup-database.sh" "$root" "$db_dir" || ! kill -0 "$pid"; then
  cat "$work/app.log" >&2
  exit 1
fi

if bash "$root/scripts/package-coconala-mac.sh" "$dmg" "$work" >"$work/delivery.log" 2>&1; then
  echo "The test image unexpectedly passed the paid-delivery checks" >&2
  exit 1
fi
cat "$work/delivery.log"
grep -qF 'DMGの公証券を確認できませんでした。' "$work/delivery.log"
[[ -z $(find "$work" -maxdepth 1 -name '*.zip' -print -quit) ]]
echo "Paid-delivery packaging correctly rejected the test image"
