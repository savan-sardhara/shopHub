#!/bin/sh
set -e

hash_file="node_modules/.package-lock-hash"
current_hash="$(sha256sum package-lock.json | awk '{print $1}')"

if [ ! -f "$hash_file" ] || [ "$(cat "$hash_file")" != "$current_hash" ]; then
  echo "Installing backend dependencies..."
  npm ci --no-audit --no-fund
  echo "$current_hash" > "$hash_file"
fi

npm run migrate:up
npm run storage:bootstrap

exec npm run dev
