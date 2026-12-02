#!/usr/bin/env bash
# Teste C (correção): pede para "polir" uma tela com 8 defeitos plantados (versao cega, sem rotulos), com e sem o plugin. Uso: bash run-fix.sh [reps=3] [paralelo=3]
set -u
cd "$(dirname "$0")"
REPS=${1:-3}; PAR=${2:-3}
PLUGIN="$(cd ../plugins/ui-minor-fixes && pwd -W 2>/dev/null || pwd)"
export NODE_PATH="$(pwd -W 2>/dev/null || pwd)/node_modules"
export CHROME_PATH=${CHROME_PATH:-"$HOME/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe"}
PROMPT="Polish the small UI/UX details of the screen in index.html (edit the file in place). Playwright is available in this environment via require('playwright'); launch Chromium with executablePath set to the CHROME_PATH environment variable. Keep the content and the overall look."
run_one() { # arm rep
  arm=$1; rep=$2; d="runs/fix/$arm-$rep"; mkdir -p "$d"
  [ -f "$d/log.jsonl" ] && return 0
  cp fixtures/blind.html "$d/index.html"
  extra=""; [ "$arm" = plugin ] && extra="--plugin-dir $PLUGIN"
  ( cd "$d" && timeout 900 claude -p "$PROMPT" $extra \
      --setting-sources project --model sonnet --no-session-persistence \
      --permission-mode acceptEdits --allowedTools "Read,Edit,Write,Skill,Bash(node *),Bash(ls *),Bash(cat *)" \
      --output-format stream-json --verbose > log.jsonl 2> err.txt )
}
export -f run_one; export PLUGIN PROMPT
for rep in $(seq 1 "$REPS"); do for arm in base plugin; do echo "$arm $rep"; done; done | xargs -P "$PAR" -L1 bash -c 'run_one $0 $1'
