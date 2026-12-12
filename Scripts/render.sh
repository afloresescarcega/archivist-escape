#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
swiftc -O -parse-as-library Game/Engine/*.swift Game/World/*.swift Scripts/Render.swift -o /tmp/last-index-render
/tmp/last-index-render
