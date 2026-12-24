#!/bin/sh
# Stamps a version on every script and stylesheet the site loads, so a browser
# never mixes a new page with old cached files. Run by the deploy, on its own
# checkout: sh tools/stamp.sh <version> [folder]
# (vendor/ keeps its name: it's big and hardly ever changes)
set -eu
v=$1; dir=${2:-.}
sed -i -E "s#((href|src)=\"(css|js)/[^\"?]+)\"#\1?v=$v\"#" "$dir/index.html"
sed -i -E "s#(from '\./[^'?]+\.js)'#\1?v=$v'#" "$dir"/js/*.js
# Nothing may slip through: a file loaded under two names would run twice
if grep -nE "(href|src)=\"(css|js)/[^\"?]+\"" "$dir/index.html" || grep -nE "(from|import) *\(?['\"]\./[^'\"?]+\.js['\"]" "$dir"/js/*.js; then
  echo "not stamped, see above" >&2; exit 1
fi
