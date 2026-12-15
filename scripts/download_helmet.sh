#!/bin/bash
# HELMET (OSF 4pwj8, CC BY 4.0): fetch annotations + image parts and verify sha256.
# Resumes partial files. Exits 1 if anything is still missing or corrupt.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
R="$ROOT/data/raw/helmet"
TRIES=60
SEGS=2 # connections per file; files in a folder download at the same time
mkdir -p "$R/image"
FAILED=0

size(){ stat -f%z "$1" 2>/dev/null || stat -c%s "$1" 2>/dev/null || echo 0; }
sha(){ shasum -a 256 "$1" | cut -d' ' -f1; }

# OSF limits each connection, so the missing bytes of a file are split into SEGS ranges.
seg(){ # out first_byte last_byte url
  local o="$1" a="$2" b="$3" u="$4" want have i
  want=$((b - a + 1))
  for ((i = 1; i <= TRIES; i++)); do
    have=$(size "$o")
    [ "$have" -eq "$want" ] && return 0
    [ "$have" -gt "$want" ] && { rm -f "$o"; have=0; }
    # OSF links expire, so each retry goes back through the redirect.
    # --fail keeps error pages out; a reply ignoring the range is caught by size/sha256.
    curl -sSfL --connect-timeout 30 --speed-limit 10000 --speed-time 60 \
      -r "$((a + have))-$b" "$u" >> "$o" || sleep 5
  done
  [ "$(size "$o")" -eq "$want" ]
}

get(){ # path size sha256 url
  local f="$1" s="$2" h="$3" u="$4" try have step k a b ok pids p
  for try in 1 2; do
    have=$(size "$f")
    if [ "$have" -lt "$s" ]; then
      step=$(((s - have + SEGS - 1) / SEGS)); pids=""; ok=1
      for ((k = 0; k < SEGS; k++)); do
        a=$((have + k * step)); b=$((a + step - 1))
        [ "$b" -ge "$s" ] && b=$((s - 1))
        [ "$a" -gt "$b" ] && continue
        seg "$f.$have.seg$k" "$a" "$b" "$u" & pids="$pids $!"
      done
      for p in $pids; do wait "$p" || ok=0; done
      [ "$ok" -eq 1 ] || { echo "FAILED $(basename "$f"): incomplete"; return 1; }
      for ((k = 0; k < SEGS; k++)); do
        [ -f "$f.$have.seg$k" ] && cat "$f.$have.seg$k" >> "$f"
      done
      rm -f "$f.$have".seg*
    fi
    if [ "$(size "$f")" -eq "$s" ] && [ "$(sha "$f")" = "$h" ]; then
      echo "ok $(basename "$f") $s"; return 0
    fi
    echo "bad checksum $(basename "$f"), starting it again"; rm -f "$f"
  done
  echo "FAILED $(basename "$f")"; return 1
}

fetch(){ # folder_api_url outdir
  local list="$2/_list.tsv" n s h u p pids=""
  if curl -sSfg --retry 5 "$1" | python3 -c "
import json,sys
for x in json.load(sys.stdin)['data']:
  a=x['attributes']
  if a['kind']=='file': print(a['name'],a['size'],a['extra']['hashes']['sha256'],x['links']['download'],sep='\t')" > "$list.tmp" && [ -s "$list.tmp" ]; then
    mv "$list.tmp" "$list"
  else
    rm -f "$list.tmp"
    [ -s "$list" ] || { echo "FAILED to list $1"; FAILED=1; return; }
    echo "listing failed, using saved list"
  fi
  while IFS=$'\t' read -r n s h u; do
    get "$2/$n" "$s" "$h" "$u" < /dev/null & pids="$pids $!"
  done < "$list"
  for p in $pids; do wait "$p" || FAILED=1; done
}

fetch "https://api.osf.io/v2/nodes/4pwj8/files/osfstorage/5e68af270cd06c008a000360/" "$R"
fetch "https://api.osf.io/v2/nodes/4pwj8/files/osfstorage/5e68b6a10cd06c008f000c45/" "$R/image"
if [ "$FAILED" -eq 0 ]; then echo "ALL_OK"; else echo "INCOMPLETE: run again to resume"; exit 1; fi
