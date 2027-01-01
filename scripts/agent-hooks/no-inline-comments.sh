#!/bin/sh
# Agent hook (PostToolUse / afterFileEdit), shared across Claude, Codex, Cursor.
#
# Tells the agent to remove inline comments its edit added (AGENTS.md
# "Comments"). Comments already in the replaced text or in the committed file
# are skipped, as are JSDoc, tool directives and comments that link to a URL.

. "$(dirname "$0")/common.sh"
require_jq advisory

input=$(cat)
file=$(printf '%s' "$input" | jq -r '.tool_input.file_path // empty')
[ -n "$file" ] && [ -f "$file" ] || exit 0
case "$file" in
  *.js | *.mjs | *.cjs | *.jsx | *.ts | *.tsx) ;;
  *) exit 0 ;;
esac

list_inline_comments() {
  awk '
    { sub(/\r$/, ""); text = $0; sub(/^[ \t]+/, "", text) }
    in_block { if (text ~ /\*\//) in_block = 0; next }
    text ~ /^\/\*\*/ { if (text !~ /\*\//) in_block = 1; next }
    text ~ /^\{?\/\*/ { if (text !~ /\*\//) in_block = 1; print text; next }
    text ~ /^\/\// { print text; next }
    match(text, /[;,(){}\[\]>][ \t]+\/\/[ \t]/) { print substr(text, RSTART + 1) }
  ' | sed 's/^[[:space:]]*//' |
    grep -vE 'https?://|@ts-|@vite|@vitest|@jest|@__PURE__|(oxlint|eslint|oxfmt|prettier)-|(istanbul|v8|c8) ignore|webpack[A-Z]|^///[[:space:]]*<'
}

known=$(
  printf '%s' "$input" |
    jq -r '.tool_input | .old_string // empty, (.edits // [] | .[].old_string // empty)' |
    list_inline_comments
  git -C "$(dirname "$file")" show "HEAD:./$(basename "$file")" 2>/dev/null |
    list_inline_comments
)
added=$(
  printf '%s' "$input" |
    jq -r '.tool_input | .content // empty, .new_string // empty, (.edits // [] | .[].new_string // empty)' |
    list_inline_comments |
    while IFS= read -r comment; do
      printf '%s\n' "$known" | grep -qxF -e "$comment" || printf '  %s\n' "$comment"
    done
)
[ -n "$added" ] || exit 0

cat >&2 <<EOF
This edit to $file added inline comments:
$added
Remove them. If the code needs explaining, simplify it, rename things or extract a well-named function, and put the reasoning in the PR description. Don't turn them into JSDoc instead. (AGENTS.md "Comments")
EOF
exit 2
