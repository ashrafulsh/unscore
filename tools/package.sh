#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../extension"
version=$(python3 -c "import json; print(json.load(open('manifest.json'))['version'])")
mkdir -p ../dist
rm -f "../dist/unscore-$version.zip"
zip -q -r -X "../dist/unscore-$version.zip" .
unzip -l "../dist/unscore-$version.zip"
