# Training

Four YOLO11s models, fine-tuned one after another. Plug in the charger first.

```bash
.venv/bin/python training/train.py all
```

If it stops, run the same command again. It continues from the last finished epoch and skips finished models.

| Model | Finds | Epochs | Image size | Time on the M5 (estimate from short runs) |
|---|---|---|---|---|
| `helmet` | motorcycle with riders, head with helmet, head without | 100 | 640 | 3.5 to 4 h |
| `plate` | number plate | 30 | 512 | about 3 h |
| `phone` | phone, head | 25 | 480 | about 5.5 h |
| `accident` | says accident or no accident for the whole photo, no boxes | 60 | 416 | under 1 h |

Training stops early if a model has not improved for 30 epochs.

- Best weights: `models/trained/<name>.pt`
- Charts and logs: `runs/<name>/`
- Test scores: `runs/<name>_test.csv`, for normal, rain, fog, night, rainy night and low-resolution photos.
  `accident` is scored by accuracy, precision and recall.

Other commands:

```bash
.venv/bin/python training/train.py helmet --test
.venv/bin/python training/train.py helmet --quick
.venv/bin/python training/train.py helmet --again --epochs 150
```

Rider count (one, two, three or more people on a bike):

```
.venv/bin/python training/riders.py          # cuts the bikes out of the HELMET videos
.venv/bin/python training/train.py riders    # copy riders.pt to riders_far.pt, it is used on video
.venv/bin/python training/riders.py close    # adds close road camera pictures (not public, see docs/DATASETS.md)
.venv/bin/python training/train.py riders_close   # copy riders_close.pt to riders.pt, it is used on photos
.venv/bin/python training/to_web.py riders 224    # the copy for the browser
```

## Choices

- **Separate models.** Each dataset labels only its own objects. Mixed together, an unlabelled plate would teach the model that it is background.
- **Triple riding** is counted from the helmet model: 3 or more heads on one motorcycle. Still to be checked on the HELMET test clips.
  If it is weak, train the optional `triple_riding` model.
- **Accidents**: do not use the photo model, it found 0 of 90 test accidents. The movement rules are in
  [ACCIDENT.md](ACCIDENT.md); they are a proof of concept and are not reliable on new crashes yet.
- **Rain, fog, night, blur and low resolution** are added to part of the training photos (`training/weather.py`).
  They are synthetic. Never report these scores as real rain or night.
- **Real rain or wet roads** appear in HELMET clips from Bago_rural, Pathein_rural and Yangon_II. Use them as a separate real-rain test.

## Known problems

- The published UVH-26 YOLO11 S and X files have infinite values in 20 and 23 BatchNorm layers. Do not fine-tune from them.
  They may also miss large vehicles; this has not been measured.
- Ultralytics YOLO11, and models trained from it, are AGPL-3.0.
- Plate training photos are grayscale, so turn plate crops grey before detection.
