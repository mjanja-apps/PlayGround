#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
exec env PORT=3002 ./target/debug/eldor
