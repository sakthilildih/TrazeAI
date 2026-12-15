#!/bin/bash
# Downloads approved P0 datasets into data/raw. Resumable (curl -C -).
set -u
R=/Users/sakthivelr/Desktop/TRAZEAI/data/raw
mkdir -p $R/helmet/image $R/cattac $R/iurs
get(){ curl -sL --retry 5 -C - -o "$1" "$2" || echo "FAIL $2"; echo "done $(basename "$1") $(du -h "$1"|cut -f1)"; }
# CATTAC (HF, Apache-2.0)
for f in detection_data.zip final_validation.zip orientation_data.zip README.md; do get $R/cattac/$f https://huggingface.co/datasets/CATTAC/wrong-way-cycling/resolve/main/$f; done
# IURS NPDS (Mendeley, CC BY 4.0)
get "$R/iurs/IURS_Number_Plate_Dataset.zip" https://data.mendeley.com/public-files/datasets/sxrnr7hwtk/files/dbdc1d8c-8e79-464e-920d-6e298b31bcc7/file_downloaded
# HELMET (OSF, CC BY 4.0)
for p in "annotation.zip buh57" "data_split.csv q7rmb" "Readme.txt pvecy"; do set -- $p; get $R/helmet/$1 https://osf.io/download/$2/; done
/usr/bin/python3 - <<'PY' > $R/helmet/image_list.tsv
import json,urllib.request
u="https://api.osf.io/v2/nodes/4pwj8/files/osfstorage/5e68b6a10cd06c008f000c45/"
while u:
    d=json.load(urllib.request.urlopen(u))
    for x in d['data']:
        a=x['attributes']; print(a['name'],a.get('size'),x['links'].get('download',''),sep='\t')
    u=d['links'].get('next')
PY
echo "helmet files: $(wc -l < $R/helmet/image_list.tsv)"
while IFS=$'\t' read n s url; do [ -n "$url" ] && get "$R/helmet/image/$n" "$url"; done < $R/helmet/image_list.tsv
echo ALL_DONE
