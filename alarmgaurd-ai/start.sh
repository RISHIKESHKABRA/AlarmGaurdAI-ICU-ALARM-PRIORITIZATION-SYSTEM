#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Node.js is not installed. Install the LTS version from https://nodejs.org"; exit 1; }
[ -d node_modules/express ] || npm install || exit 1
echo "Open http://localhost:4000 in your browser. Keep this window open."
npm start
