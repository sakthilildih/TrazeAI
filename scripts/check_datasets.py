"""Check data/processed: files pair up, images open, boxes are valid, no group crosses a split. Prints counts."""
import collections
import re
import sys
from pathlib import Path

import yaml
from PIL import Image

P = Path(__file__).resolve().parent.parent / "data/processed"
GROUP = {
    "helmet": lambda s: s,
    "triple_riding": lambda s: s.rsplit("_", 1)[0],
    "plate": lambda s: s.rsplit("_", 1)[0],
    "phone": lambda s: s,
    "accident": lambda s: re.sub(r"(_\d+|_?\(\d+\))$", "", s),
}
bad = 0
for name, group in GROUP.items():
    d, groups = P / name, collections.defaultdict(set)
    det = name != "accident"
    names = yaml.safe_load((d / "data.yaml").read_text())["names"] if det else None
    print(f"\n{name}")
    for s in ("train", "val", "test"):
        ims = sorted((d / "images" / s).glob("*") if det else (d / s).glob("*/*"))
        count, empty = collections.Counter(), 0
        for f in ims:
            groups[group(f.stem)].add(s)
            try:
                with Image.open(f) as im:
                    im.load()
            except Exception as e:
                bad += 1
                print("  unreadable", f, e)
            if not det:
                count[f.parent.name] += 1
                continue
            lines = (d / "labels" / s / f"{f.stem}.txt").read_text().splitlines()
            empty += not lines
            for l in lines:
                c, x, y, w, h = l.split()
                x, y, w, h = map(float, (x, y, w, h))
                if int(c) not in names or min(w, h) <= 0 or min(x-w/2, y-h/2) < -1e-5 or max(x+w/2, y+h/2) > 1+1e-5:
                    bad += 1
                    print("  bad box", f, l)
                count[names[int(c)]] += 1
        if det and len(ims) != len(list((d / "labels" / s).glob("*.txt"))):
            bad += 1
            print("  image/label count differs", s)
        print(f"  {s:5} images {len(ims):6}  no boxes {empty:5}  {dict(sorted(count.items()))}")
    leaks = [g for g, v in groups.items() if len(v) > 1]
    bad += len(leaks)
    print(f"  groups {len(groups)}, shared between splits {len(leaks)} {leaks[:3]}")
print("\nALL OK" if not bad else f"\n{bad} PROBLEMS")
sys.exit(bool(bad))
