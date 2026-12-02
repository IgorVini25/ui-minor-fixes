#!/usr/bin/env bash
# Teste B (criação de telas): gera index.html com e sem o plugin. Uso: bash run-creation.sh [reps=3] [paralelo=4]
set -u
cd "$(dirname "$0")"
REPS=${1:-3}; PAR=${2:-4}
PLUGIN="$(cd ../plugins/ui-minor-fixes && pwd -W 2>/dev/null || pwd)"
run_one() { # arm prompt rep
  arm=$1; p=$2; rep=$3
  d="runs/${OUT:-creation}/$arm/$p-$rep"; mkdir -p "$d"
  [ -f "$d/index.html" ] && return 0
  extra=""; [ "$arm" = plugin ] && extra="--plugin-dir $PLUGIN"
  ( cd "$d" && timeout 600 claude -p "$(cat ../../../../prompts/$p.txt)" $extra \
      --setting-sources project --model sonnet --no-session-persistence \
      --permission-mode acceptEdits --allowedTools "Write,Edit,Read,Skill" \
      --output-format stream-json --verbose > log.jsonl 2> err.txt )
}
export -f run_one; export PLUGIN
for rep in $(seq 1 "$REPS"); do for p in ${PROMPTS:-b1 b2 b3 b4 b5 b6}; do for arm in ${ARMS:-base plugin}; do
  echo "$arm $p $rep"; done; done; done | xargs -P "$PAR" -L1 bash -c 'run_one $0 $1 $2'
