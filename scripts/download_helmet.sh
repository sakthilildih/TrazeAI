#!/bin/bash
# HELMET (OSF 4pwj8, CC BY 4.0): fetch annotations + image parts and verify sha256.
# Resumes partial files. Exits 1 if anything is still missing or corrupt.
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
R="$ROOT/data/raw/helmet"
TRIES=40
mkdir -p "$R/image"
FAILED=0

size(){ stat -f%z "$1" 2>/dev/null || stat -c%s "$1" 2>/dev/null || echo 0; }
sha(){ shasum -a 256 "$1" | cut -d' ' -f1; }

get(){ # path size sha256 url
  local f="$1" s="$2" h="$3" u="$4" i have restarted=0
  for ((i = 1; i <= TRIES; i++)); do
    have=$(size "$f")
    if [ "$have" -eq "$s" ] && [ "$(sha "$f")" = "$h" ]; then
      echo "ok $(basename "$f") $s"; return 0
    fi
    if [ "$have" -ge "$s" ]; then # complete but wrong: one clean restart
      [ "$restarted" -eq 1 ] && break
      echo "bad checksum, restarting $(basename "$f")"; rm -f "$f"; restarted=1
    fi
    # OSF links expire, so each retry goes back through the redirect
    curl -sSfL --connect-timeout 30 --speed-limit 10000 --speed-time 60 -C - -o "$f" "$u" || sleep 10
  done
  # the last attempt may have completed the file
  if [ "$(size "$f")" -eq "$s" ] && [ "$(sha "$f")" = "$h" ]; then echo "ok $(basename "$f") $s"; return 0; fi
  echo "FAILED $(basename "$f") have $(size "$f") of $s"; return 1
}

fetch(){ # folder_api_url outdir
  local list="$2/_list.tsv" n s h u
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
    get "$2/$n" "$s" "$h" "$u" < /dev/null || FAILED=1
  done < "$list"
}

fetch "https://api.osf.io/v2/nodes/4pwj8/files/osfstorage/5e68af270cd06c008a000360/" "$R"
fetch "https://api.osf.io/v2/nodes/4pwj8/files/osfstorage/5e68b6a10cd06c008f000c45/" "$R/image"
if [ "$FAILED" -eq 0 ]; then echo "ALL_OK"; else echo "INCOMPLETE: run again to resume"; exit 1; fi
