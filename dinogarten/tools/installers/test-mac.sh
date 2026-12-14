#!/bin/bash
# Install only on a disposable, hosted macOS runner. Never replace a developer's copy.
set -euo pipefail
if [[ "$(uname -s)" != Darwin || "${GITHUB_ACTIONS:-}" != true || "${RUNNER_ENVIRONMENT:-}" != github-hosted ]]; then
  echo "This test requires a disposable GitHub-hosted Mac." >&2
  exit 1
fi
cd "$(dirname "$0")/../.."
app=/Applications/Dinogarten.app
pkg="$PWD/release/Dinogarten-mac.pkg"
if [[ -e "$app" || -L "$app" ]]; then
  echo "Refusing to replace an existing Dinogarten installation." >&2
  exit 1
fi

profile=$(mktemp -d "$RUNNER_TEMP/dinogarten.XXXXXXXX")
trap 'rm -rf "$profile"' EXIT
for phase in create resume; do
  sudo /usr/sbin/installer -pkg "$pkg" -target /
  codesign --verify --deep --strict "$app"
  lipo "$app/Contents/MacOS/Dinogarten" -verify_arch arm64 x86_64
  node tools/installers/test-installed-game.mjs "$app/Contents/MacOS/Dinogarten" "$profile" "$phase" release/mac-game.png
done
