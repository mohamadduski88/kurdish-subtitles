#!/usr/bin/env bash
# Kurdish Subtitles addon — double-click friendly starter for Zorin OS / Linux.
# If double-clicking opens a text editor instead of running:
#   Right-click this file -> Properties -> Permissions -> tick "Allow executing file as program"
#   Then double-click -> "Run in Terminal" (or "Execute").
set -e
cd "$(dirname "$0")"

echo "Kurdish Subtitles addon"
echo "-----------------------"

if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "Node.js is not installed yet. One-time setup:"
  echo "  1. Open the Software store on Zorin."
  echo "  2. Search for: Node.js"
  echo "  3. Install it, then run this file again."
  echo ""
  echo "Or open Xfce Terminal and run:"
  echo "  sudo apt update && sudo apt install -y nodejs npm"
  read -r -p "Press Enter to close..."
  exit 1
fi

echo "Node: $(node --version)"

if [ ! -d node_modules ]; then
  echo "First run: installing the addon's parts (takes a minute)..."
  npm install
fi

echo ""
echo "Starting the addon. Leave this window open while you watch."
echo "In Stremio, paste this into the search bar at the top and press Enter:"
echo ""
echo "    http://127.0.0.1:7000/manifest.json"
echo ""
echo "Then click Install. Press Ctrl+C here to stop the addon."
echo ""

exec npm start
