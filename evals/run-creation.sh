#!/usr/bin/env bash
# Gera telas com e sem o plugin. Uso: bash run-creation.sh [reps=3] [paralelo=4]
# Variáveis: PROMPTS="d01 d02" ARMS="base plugin" OUT=pasta MODE=prevention|full MODEL=sonnet SEED=arquivo PLUGIN=pasta
#   MODE=prevention: só Read/Write/Edit/Skill (mede o efeito das instruções ao escrever)
#   MODE=full: também Bash(node *) com Playwright disponível nos dois braços (fluxo real da skill)
set -u
cd "$(dirname "$0")"
REPS=${1:-3}; PAR=${2:-4}
export PLUGIN=${PLUGIN:-"$(cd ../plugins/ui-minor-fixes && pwd -W 2>/dev/null || pwd)"}
export NODE_PATH="$(pwd -W 2>/dev/null || pwd)/node_modules"
export CHROME_PATH=${CHROME_PATH:-"$HOME/AppData/Local/ms-playwright/chromium-1243/chrome-win64/chrome.exe"}
export MODE=${MODE:-prevention} MODEL=${MODEL:-sonnet} OUT=${OUT:-creation}
run_one() { # arm prompt rep
  arm=$1; p=$2; rep=$3
  d="runs/$OUT/$arm/$p-$rep"; mkdir -p "$d"
  [ -n "${SEED:-}" ] && [ ! -f "$d/index.html" ] && cp "$SEED" "$d/index.html" # tela pronta para pedidos de correção
  [ -f "$d/log.jsonl" ] && grep -q '"type":"result"' "$d/log.jsonl" && return 0
  extra=""; [ "$arm" = plugin ] && extra="--plugin-dir $PLUGIN"
  prompt="$(cat prompts/$p.txt)"; tools="Write,Edit,Read,Skill"
  if [ "$MODE" = full ]; then
    prompt="$prompt Environment note: Playwright is available via require('playwright'); launch Chromium with executablePath set to the CHROME_PATH environment variable."
    tools="Write,Edit,Read,Skill,Bash(node *),Bash(ls *)"
  fi
  ( cd "$d" && timeout 900 claude -p "$prompt" $extra \
      --setting-sources project --model "$MODEL" --no-session-persistence \
      --permission-mode acceptEdits --allowedTools "$tools" \
      --output-format stream-json --verbose > log.jsonl 2> err.txt )
}
export -f run_one
for rep in $(seq 1 "$REPS"); do for p in ${PROMPTS:-b1 b2 b3 b4 b5 b6}; do for arm in ${ARMS:-base plugin}; do
  echo "$arm $p $rep"; done; done; done | xargs -P "$PAR" -L1 bash -c 'run_one $0 $1 $2'
