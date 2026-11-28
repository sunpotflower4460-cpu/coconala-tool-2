#!/usr/bin/env bash
set -euo pipefail

if [[ ${1:-} == -- ]]; then shift; fi
if [[ $# != 2 ]]; then
  echo "使い方: pnpm package:coconala:mac /path/to/installer.dmg /path/to/output-directory" >&2
  exit 1
fi
if [[ $(uname -s) != Darwin ]]; then
  echo "署名・公証を検証するために macOS が必要です。" >&2
  exit 1
fi
if [[ ! -f $1 || $1 != *.dmg || ! -d $2 ]]; then
  echo "既存の DMG ファイルと出力先ディレクトリを指定してください。" >&2
  exit 1
fi

root=$(cd "$(dirname "$0")/.." && pwd)
dmg="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
output=$(cd "$2" && pwd)
version=$(node -p 'require(process.argv[1]).version' "$root/package.json")
name="mitsumori-desk-${version}-macOS.zip"
[[ ! -e $output/$name ]] || { echo "既存の ZIP があります: $output/$name" >&2; exit 1; }
work=$(mktemp -d "$output/.coconala-package.XXXXXXXX")
mount_point="$work/mount"
mounted=0

cleanup() {
  if [[ $mounted == 1 ]] && ! hdiutil detach "$mount_point" >/dev/null; then
    echo "DMG を取り出してから一時ディレクトリを削除してください: $work" >&2
    return
  fi
  rm -rf -- "$work"
}
trap cleanup EXIT

delivery_dmg="$work/mitsumori-desk-${version}.dmg"
cp "$dmg" "$delivery_dmg"
hdiutil verify "$delivery_dmg"
if ! xcrun stapler validate "$delivery_dmg"; then
  echo "DMGの公証券を確認できませんでした。" >&2
  exit 1
fi
mkdir "$mount_point"
hdiutil attach -readonly -nobrowse -mountpoint "$mount_point" "$delivery_dmg" >/dev/null
mounted=1

app="$mount_point/mitsumori-desk.app"
codesign --verify --deep --strict -R='anchor apple generic and identifier "com.mitsumoridesk.desktop" and certificate 1[field.1.2.840.113635.100.6.2.6] exists and certificate leaf[field.1.2.840.113635.100.6.1.13] exists' "$app"
spctl --assess --type execute "$app"
app_version=$(/usr/libexec/PlistBuddy -c 'Print CFBundleShortVersionString' "$app/Contents/Info.plist")
if [[ $app_version != "$version" ]]; then
  echo "DMG のバージョン ($app_version) がこのチェックアウト ($version) と一致しません。" >&2
  exit 1
fi
hdiutil detach "$mount_point" >/dev/null
mounted=0

cp "$root/docs/QUICK_START_GUIDE.md" "$work/はじめにお読みください.txt"
cp "$root/docs/USER_MANUAL.md" "$work/利用マニュアル.txt"
zip -q -j "$work/$name" "$delivery_dmg" "$work/はじめにお読みください.txt" "$work/利用マニュアル.txt"
unzip -tq "$work/$name"
if (( $(stat -f %z "$work/$name") > 200000000 )); then
  echo "ZIP がトークルームの添付上限 (200MB) を超えました。" >&2
  exit 1
fi

ln "$work/$name" "$output/$name"
shasum -a 256 "$output/$name"
