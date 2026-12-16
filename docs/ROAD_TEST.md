# Test on real road video, 16 December 2026

The photo scores in training do not carry over to street video. Run it again with:

```
.venv/bin/python training/test_road.py run
.venv/bin/python training/test_road.py score
```

## Helmet and triple riding (HELMET test clips, 1,682 motorcycles)

The helmet model learned from Indian photos and never saw these Myanmar clips. Each motorcycle is judged over its
frames, one frame a second. Settings were chosen on the val clips.

| | Real cases | Alerts | Alerts that were right | Cases caught |
| --- | --- | --- | --- | --- |
| Motorcycle found | 1,682 | | | 93% |
| No helmet | 551 | 897 | 50% | 82% |
| Triple riding (3 or more heads) | 108 | 123 | 32% | 36% |

Seen by eye: coloured helmets are taken for bare heads, caps and sun hats for helmets, and heads that hide each
other or small children are not counted.

## Plate and phone (5 clips: 4 stock, 1 from Kochi)

No labels, so this is judged by eye only.

- **Plate**: on the whole street picture it marks shop boards and adverts. On cropped vehicles it works much better:
  most of the 40 random boxes checked were plates. Always crop the vehicle first. The middle plate is only
  25 pixels wide, too small to read; only 37 of 865 boxes were 60 pixels or wider.
- **Phone**: not usable from a street camera. The 32 boxes checked were almost all heads, mirrors or lights.
