# Training datasets

Built by `scripts/prepare_datasets.py` from `data/raw` into `data/processed` (not in git).
Check them with `scripts/check_datasets.py`.

Detection sets are in YOLO format: `images/{train,val,test}`, `labels/{train,val,test}`, `data.yaml`.
`data.yaml` holds an absolute `path:`. Change that line if you train on another machine.

| Set | Class IDs | Train / val / test images | Source |
|---|---|---|---|
| `helmet` | 0 `motorcycle_with_rider`, 1 `no_helmet`, 2 `helmet` | 1,880 / 259 / 253 | EdgeVision, India, CC BY 4.0 |
| `triple_riding` | 0 `one_rider`, 1 `two_riders`, 2 `triple_riding` | 8,731 / 920 / 1,820 | HELMET, Myanmar, CC BY 4.0 |
| `plate` | 0 `number_plate` | 7,550 / 179 / 187 | IURS NPDS, India, CC BY 4.0 |
| `phone` | 0 `phone`, 1 `head` | 18,765 / 1,730 / 2,349 | FPI-Det, MIT per its README |
| `accident` (image folders, no boxes) | `accident`, `no_accident` | 623 / 140 / 226 | [Kaggle CCTV accidents](https://www.kaggle.com/datasets/ckay16/accident-detection-from-cctv-footage): open database, but the pictures come from YouTube and belong to their authors, so none are in this repository |

## Boxes per class

| Set | Class | Train | Val | Test |
|---|---|---|---|---|
| helmet | motorcycle_with_rider | 3,020 | 397 | 376 |
| helmet | no_helmet | 2,314 | 266 | 230 |
| helmet | helmet | 1,272 | 192 | 207 |
| triple_riding | one_rider | 15,573 | 1,691 | 3,211 |
| triple_riding | two_riders | 10,886 | 1,054 | 1,929 |
| triple_riding | triple_riding (3 or more) | 4,484 | 188 | 329 |
| plate | number_plate | 8,076 | 191 | 194 |
| phone | phone | 8,322 | 795 | 1,102 |
| phone | head | 24,941 | 1,318 | 2,967 |
| accident | accident (images) | 288 | 84 | 90 |
| accident | no_accident (images) | 335 | 56 | 136 |

## What each class means

- `motorcycle_with_rider`: one box around the motorcycle and everyone on it.
- `helmet` / `no_helmet`: one box per **head**.
- `one_rider` / `two_riders` / `triple_riding`: one box per motorcycle. The class is the number of people on it,
  including a child in front. `triple_riding/boxes.csv` keeps the helmet label for each seat and the track id.
- `phone` / `head`: the phone and the head. The phone rule uses the distance between them.

## How the splits were made

- **helmet**: split by runs of 20 neighbouring photos; look-alike photos stay together.
- **triple_riding**: the authors' own split by clip. 1 frame in 10 is kept, plus 1 in 4 for training frames with 3 or more people.
  The same camera sites appear in all splits.
- **plate**: redone. The published split has flipped and rotated copies of the same photo in train and test.
- **phone**: published split, minus 35 training images that look like a val or test image.
- **accident**: redone by source video. The published split has frames of the same video in train and test. The crash model
  learns from enlarged vehicle cut-outs of these pictures (`training/crash.py`).

## Close road camera pictures

Pictures of riders from road cameras in Tamil Nadu, used with permission. They are used for two things: to teach the model
that counts the people on a bike, and as the samples on the website. The pictures themselves are not public. The samples have
blurred faces and their real number plates (`training/samples.py`). Days used for training were never used for testing.

## Left out

- **Mapua**: its boxes cover the whole rider, not the head, some riders have no box, and noise was added to the images.
- **Vehicles and people**: pretrained models are used (UVH-26, YOLO11), so there is no training set.
- **Speed, wrong-side riding**: rules on tracks. CATTAC (e-bikes) can test the wrong-side rule.
- **Insurance, FC, PUC**: simulated records.

## Limits

- Plate images are grayscale, and the val and test sets are small.
- Phone images are mostly close-ups of people on foot, not riders.
- Accident comes from only 32 videos, so its score will be rough.
- Everything in `helmet` and `triple_riding` that we viewed is daytime.
