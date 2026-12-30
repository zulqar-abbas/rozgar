#!/bin/bash
# The second computer's part of the refresh. Looks at the companies GitHub's servers cannot reach and puts the answers on the
# branch "refresh-help", where the next run on GitHub picks them up. It changes nothing else in the repository.
# Runs in the copy of the project that install.sh makes, never in the folder you work in: it throws local changes away.
set -euo pipefail

main() {
  cd "$(dirname "$0")/../.."
  if [ ! -f .refresh/second-computer ]; then echo "This only runs in the copy made by scripts/mac/install.sh"; exit 1; fi

  git fetch --quiet --prune origin
  git checkout --quiet --force --detach origin/main
  # When each job was last seen, from the newest update, also when it is not merged yet.
  rm -f data/last-seen.json && git checkout --quiet origin/main -- data
  newest=$(git for-each-ref --sort=-committerdate --count=1 --format='%(refname)' refs/remotes/origin/refresh)
  if [ -n "$newest" ]; then git show "$newest:data/last-seen.json" > data/last-seen.json; fi

  lock=$(git rev-parse origin/main:package-lock.json)
  if [ "$(cat .refresh/lock 2>/dev/null)" != "$lock" ]; then npm ci --no-audit --no-fund --silent && echo "$lock" > .refresh/lock; fi
  rm -f .refresh/help.json
  npm run --silent refresh:help

  file=$(git hash-object -w .refresh/help.json)
  tree=$(printf '100644 blob %s\thelp.json\n' "$file" | git mktree)
  before=$(git rev-parse --quiet --verify origin/refresh-help || true)
  commit=$(git commit-tree "$tree" ${before:+-p "$before"} -m "chore(data): look at sites GitHub cannot reach")
  git push --quiet origin "$commit:refs/heads/refresh-help"
  echo "Answers saved for the next run on GitHub."
}
main "$@"
exit 0
