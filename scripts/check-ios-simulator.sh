#!/usr/bin/env bash
set -euo pipefail

app=$1
screenshot=$2
root=$(cd "$(dirname "$0")/.." && pwd)
identifier=$(/usr/libexec/PlistBuddy -c 'Print CFBundleIdentifier' "$app/Info.plist")
[[ $identifier == com.mitsumoridesk.ios ]]

# Use an installed iPhone device type on the latest available iOS runtime.
read -r runtime device_type < <(
  xcrun simctl list devices available --json | jq -er '
    .devices | to_entries
    | map(select(.key | startswith("com.apple.CoreSimulator.SimRuntime.iOS-")))
    | sort_by(.key | split(".")[-1] | split("-")[1:] | map(tonumber))
    | reverse[]
    | .key as $runtime
    | .value[]
    | select(.name | startswith("iPhone "))
    | select(.deviceTypeIdentifier != null)
    | [$runtime, .deviceTypeIdentifier]
    | @tsv' | sed -n '1p'
)
device=$(xcrun simctl create MitsumoriSmoke "$device_type" "$runtime")
trap 'xcrun simctl shutdown "$device" >/dev/null 2>&1 || true; xcrun simctl delete "$device" >/dev/null' EXIT
xcrun simctl bootstatus "$device" -b
xcrun simctl install "$device" "$app"
xcrun simctl launch "$device" "$identifier"
container=$(xcrun simctl get_app_container "$device" "$identifier" data)
bash "$root/scripts/check-startup-database.sh" "$root" "$container"
xcrun simctl io "$device" screenshot "$screenshot"
xcrun simctl terminate "$device" "$identifier"
