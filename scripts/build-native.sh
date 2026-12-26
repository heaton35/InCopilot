#!/usr/bin/env bash
# 编译 macOS 原生音频捕获组件（Core Audio Process Tap，需 macOS 14.2+）
# Build the macOS native audio capture helper (Core Audio Process Tap, macOS 14.2+ required)
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p native
clang -arch x86_64 -framework Foundation -framework CoreAudio \
  -framework AudioToolbox -fobjc-arc \
  native-src/audio-helper.m -o native/audio-helper
chmod +x native/audio-helper
echo "Built native/audio-helper (x86_64; runs on Apple Silicon via Rosetta 2)"
