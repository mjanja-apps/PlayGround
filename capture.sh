#!/usr/bin/env bash
set -euo pipefail

: "${CAPTURE_URL:?Set CAPTURE_URL}"
: "${CAPTURE_DIR:?Set CAPTURE_DIR}"
: "${RUNTIME_DIR:?Set RUNTIME_DIR}"

/usr/bin/time -p mkdir -p "$CAPTURE_DIR"

set +e
/usr/bin/time -p node "$RUNTIME_DIR/scripts/default-capture.mjs"
status=$?
set -e

if [[ $status -eq 75 ]]; then
  exit 75
elif [[ $status -ne 0 ]]; then
  exit 1
fi

for image in final-desktop.png final-mobile.png; do
  if [[ ! -s "$CAPTURE_DIR/$image" ]]; then
    echo "Capture rendering defect: $image was not created." >&2
    exit 1
  fi
done

exit 0
