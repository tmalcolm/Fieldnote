#!/bin/sh
set -eu

BUNDLE_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
SITE_DIR="$BUNDLE_DIR/site"

case "$(uname -m)" in
  arm64) SERVER="$BUNDLE_DIR/bin/bagpipe-server-macos-arm64" ;;
  x86_64) SERVER="$BUNDLE_DIR/bin/bagpipe-server-macos-amd64" ;;
  *)
    echo "This Mac's processor is not supported by this bundle."
    printf "Press Return to close this window. "
    read -r _
    exit 1
    ;;
esac

if [ ! -f "$SITE_DIR/index.html" ]; then
  echo "The offline app is missing site/index.html."
  printf "Press Return to close this window. "
  read -r _
  exit 1
fi

if [ ! -f "$SERVER" ]; then
  echo "The bundled Mac server was not found."
  printf "Press Return to close this window. "
  read -r _
  exit 1
fi

chmod u+x "$SERVER"
exec "$SERVER" --root "$SITE_DIR" --open-browser
