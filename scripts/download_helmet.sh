#!/bin/bash
# HELMET (OSF 4pwj8, CC BY 4.0): fetch annotation + image parts, verify sha256. Resumable.
R=/Users/sakthivelr/Desktop/TRAZEAI/data/raw/helmet; mkdir -p $R/image; cd $R
fetch(){ # folder_url outdir
 curl -s -g "$1" | /Users/sakthivelr/Desktop/TRAZEAI/.venv/bin/python -c "
import json,sys
for x in json.load(sys.stdin)['data']:
  a=x['attributes']
  if a['kind']=='file': print(a['name'],a['size'],a['extra']['hashes']['sha256'],x['links']['download'],sep='\t')" > "$2/_list.tsv"
 while IFS=$'\t' read n s h u; do
  if [ "$(shasum -a 256 "$2/$n" 2>/dev/null|cut -d' ' -f1)" = "$h" ]; then echo "have $n"; continue; fi
  rm -f "$2/$n"; curl -sL --retry 8 -o "$2/$n" "$u"
  [ "$(shasum -a 256 "$2/$n"|cut -d' ' -f1)" = "$h" ] && echo "ok $n $s" || echo "BADHASH $n"
 done < "$2/_list.tsv"; }
fetch "https://api.osf.io/v2/nodes/4pwj8/files/osfstorage/5e68af270cd06c008a000360/" .
fetch "https://api.osf.io/v2/nodes/4pwj8/files/osfstorage/5e68b6a10cd06c008f000c45/" image
echo ALL_DONE
