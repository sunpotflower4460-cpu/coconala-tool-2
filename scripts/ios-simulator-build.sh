#!/usr/bin/env bash
# Intel MacのiOS Simulator向けにアプリをビルドする。
# `tauri ios build --target x86_64` は実機向けのアーカイブになって失敗するため、
# Rustのビルドとxcodebuildを分けて実行する。Apple Siliconでは
# `pnpm tauri ios build --debug --target aarch64-sim` を使う。
#   使い方: pnpm ios:setup && pnpm ios:sim:build
set -euo pipefail

root=$(cd "$(dirname "$0")/.." && pwd)
apple="$root/src-tauri/gen/apple"
[[ -f $apple/project.yml ]] || { echo "先に pnpm ios:setup を実行してください。" >&2; exit 1; }
[[ $(uname -m) == x86_64 ]] || { echo "このスクリプトはIntel Mac用です。" >&2; exit 1; }
export PATH="$HOME/.cargo/bin:$PATH"
export IPHONEOS_DEPLOYMENT_TARGET=16.0
cd "$root"

pnpm build --mode ios
cargo build --manifest-path src-tauri/Cargo.toml --target x86_64-apple-ios \
  --release --lib --features tauri/custom-protocol
mkdir -p "$apple/Externals/x86_64/release"
cp src-tauri/target/x86_64-apple-ios/release/libmitsumori_desk_lib.a \
  "$apple/Externals/x86_64/release/libapp.a"

node --input-type=module -e '
  import { readFileSync, writeFileSync } from "node:fs";
  import { simulatorProjectSpec } from "./scripts/ios-project-spec.mjs";
  const spec = readFileSync("src-tauri/gen/apple/project.yml", "utf8");
  writeFileSync("src-tauri/gen/apple/project.sim.yml", simulatorProjectSpec(spec));
'
(cd "$apple" && xcodegen generate --spec project.sim.yml)

# tauri ios build が行う Info.plist の合成を、ここで同じように行う。
plist="$apple/mitsumori-desk_iOS/Info.plist"
plutil -convert xml1 "$plist"
for key in CFBundleDevelopmentRegion CFBundleLocalizations; do
  /usr/libexec/PlistBuddy -c "Delete :$key" "$plist" 2>/dev/null || true
done
/usr/libexec/PlistBuddy -c "Merge $root/src-tauri/Info.ios.plist" "$plist"
version=$(node -p 'require("./src-tauri/tauri.ios.conf.json").version')
/usr/libexec/PlistBuddy -c "Set :CFBundleShortVersionString $version" \
  -c "Set :CFBundleVersion $version" "$plist"

xcodebuild -quiet -project "$apple/mitsumori-sim.xcodeproj" -scheme mitsumori-desk_iOS \
  -configuration release -sdk iphonesimulator -derivedDataPath "$apple/build/sim-derived" \
  ARCHS=x86_64 EXCLUDED_ARCHS= CODE_SIGNING_ALLOWED=NO build

app=$(find "$apple/build/sim-derived/Build/Products" -maxdepth 2 -name '*.app' -print -quit)
[[ -n $app ]]
# Simulatorでの起動とStoreKitのため、ローカル署名(ad-hoc)を付ける。
codesign --force --sign - "$app"
echo "OK  $app"
