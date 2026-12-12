#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
swiftc -O -whole-module-optimization -parse-as-library Game/Engine/*.swift Game/World/*.swift Scripts/Bake.swift -o /tmp/last-index-bake
/tmp/last-index-bake "$@"
