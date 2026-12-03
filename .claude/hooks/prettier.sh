#!/usr/bin/env bash
# PostToolUse hook: formats the file Claude just wrote or edited with the workspace's own
# Prettier. Only files under web/ are touched; .prettierignore is respected and unknown file
# types are skipped. Never blocks: any failure exits 0 and `just lint` will still catch it.

file=$(jq -r '.tool_response.filePath // .tool_input.file_path // empty')
repo="${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"

case "$file" in
  "$repo"/web/*) ;;
  *) exit 0 ;;
esac
case "$file" in
  *.ts | *.tsx | *.js | *.mjs | *.cjs | *.json | *.css | *.md | *.yaml | *.yml | *.astro) ;;
  *) exit 0 ;;
esac
[ -f "$file" ] || exit 0

# Node comes from nvm (.nvmrc); fall back to whatever node is on PATH.
if [ -s "$HOME/.nvm/nvm.sh" ]; then
  # shellcheck disable=SC1091
  . "$HOME/.nvm/nvm.sh" >/dev/null 2>&1
  nvm use "$(cat "$repo/.nvmrc" 2>/dev/null)" >/dev/null 2>&1
fi

prettier="$repo/web/node_modules/.bin/prettier"
[ -x "$prettier" ] || exit 0

cd "$repo/web" && "$prettier" --write --log-level=warn --ignore-unknown "$file" >/dev/null 2>&1
exit 0
