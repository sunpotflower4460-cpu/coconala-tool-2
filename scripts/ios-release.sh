#!/usr/bin/env bash
# App Store Connectへ提出するIPAを作る。アップロードはしない。
#   使い方: APPLE_DEVELOPMENT_TEAM=<チームID> bash scripts/ios-release.sh <ビルド番号>
# Xcodeに開発者アカウントでサインインしていること。初回はXcodeがBundle IDや
# 配布用の証明書・プロファイルをApple側へ登録することがある。
set -euo pipefail

build_number=${1:-}
[[ $build_number =~ ^[1-9][0-9]*$ ]] || { echo "ビルド番号(1以上の整数)を指定してください。" >&2; exit 1; }
[[ -n ${APPLE_DEVELOPMENT_TEAM:-} ]] || { echo "APPLE_DEVELOPMENT_TEAM を指定してください。" >&2; exit 1; }

cd "$(dirname "$0")/.."
export PATH="$HOME/.cargo/bin:$PATH"

pnpm check:appstore
pnpm ios:setup
pnpm tauri ios build --export-method app-store-connect --build-number "$build_number"
find src-tauri/gen/apple/build -name '*.ipa' -print
