# Finding crashes

## The crash model, 19 December 2026 (this is what the website runs)

`training/crash.py` trains a YOLO11s classifier on vehicles cut out of the picture, twice their size, at 224 px. Five pictures
a second are checked. The alarm goes off when the mean of 3 scores at one place is 0.70 or more and at least 0.35 above the
pictures before it.

| Test | Result |
| --- | --- |
| Crashes not used for training | 6 of 8 found, 2 of them with an alarm just before the crash |
| Normal traffic, 2.5 minutes | 6 false alarms |

The limits were chosen on these same 8 crashes, so new ones may be harder. It is experimental and not ready for real roads.
On the website a crash calls the nearest ambulance by itself, and an officer can call it back. No real service is contacted.
The scenes are made by `training/crash_scenes.py`.

## The older rules without a model (proof of concept)

YOLO finds the vehicles, the tracker follows them, and an alert needs two signs:

1. **A hit**: two vehicles touch and stop closing in at once, or one vehicle loses speed faster than brakes can.
2. **Stillness**: a vehicle that was moving now stands still.

Boxes that only touch are not enough. In busy traffic they overlap all the time.

## Run it

```
.venv/bin/python rules/accident.py VIDEO     # alerts, marked video and JSON in runs/accident/out
.venv/bin/python rules/clips.py              # once, before scoring: find the vehicles in all clips
.venv/bin/python rules/accident.py --tune    # clips used to choose the limits
.venv/bin/python rules/accident.py --test    # clips never used to choose them
```

A Kaggle sequence also works as VIDEO, for example `kaggle/test3`. The limits are in `LIMITS` in `rules/accident.py`.

## Results, 16 December 2026

| Clips | Crashes found | False alarms on normal traffic |
| --- | --- | --- |
| Tuning | 6 of 12 | 5 in 1.33 hours |
| **Unseen** | **0 of 13** | 1 in 1.59 hours |

On the six it found, the alert came about 1.7 s after the hit (middle value).

**It is not ready for real use.** The limits fit the tuning crashes and do not carry over to new ones. Why the unseen
crashes were missed:

- Car against a pole or railing, or a truck tipping over (5 clips): often no sudden stop was measured.
- Slow hits (3 clips): below the closing speed limit.
- The rest: the cars kept rolling, the clip ended too soon, the parked car did not move, or the hit was far away.

We have now looked at these 13, so they can no longer count as unseen if the limits change. New crash videos are
needed for a fair score.

## Keep in mind

- Only 25 crash clips, almost all cars, none from India. One has a motorcycle, and it was missed.
- The Kaggle frames have no frame rate. 5 a second is an estimate, so speeds and alert times are rough.
- Most normal traffic clips are 10 s long and from Myanmar.
- `person_down`, `fallen_two_wheeler`, `crowd_forming`, `traffic_diverting` and `video_classifier` are not built.
- The saved video hides heads and the plates it finds. It can miss some, so check it before showing it.
