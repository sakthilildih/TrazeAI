# Engine: from a road video to violations

Give it a road video. It finds every vehicle and person, follows them, checks the rules, and writes what the website
needs: boxes, violations, evidence pictures, and a copy of the video with faces and number plates blurred into the
picture.

## Run it

```bash
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python engine/run.py mandalay
```

You also need [ffmpeg](https://ffmpeg.org). Then start the website (`cd web && npm install && npm run dev`) and open `/app/live`.

| Command | What it does |
| --- | --- |
| `engine/run.py mandalay` | One clip from `clips.json`. About 2 minutes for 30 seconds of video on an Apple M5. |
| `engine/run.py --all` | All clips. |
| `engine/run.py mandalay --again` | Only the rules again, with what the models saw last time. |

**The Mumbai clip is not in this repository**, because its licence does not allow passing the video on. Download it
free from [Pixabay, clip 120678](https://pixabay.com/videos/id-120678/), save it as
`samples/stock/120678-721759752.mp4`, and run `engine/run.py mumbai`. Its results are already in
`web/public/footage/mumbai`, so the review page shows its cases without the video.

## How it works

1. **Look** (`see.py`). Ten pictures a second. One model finds vehicles; it was trained on Indian CCTV. If the camera
   moves, the movement is measured from the background and taken out.
2. **Look closer.** Every motorbike that is near enough is cut out and enlarged. Other models look at that cut-out for
   heads with and without a helmet, people, phones and plates. Each head is looked at twice, in colour and in grey,
   because a black helmet looks like hair in one of them but seldom in both.
3. **Follow** (`../rules/tracking.py`). Each road user keeps one number from picture to picture. Each person belongs to
   one motorbike only.
4. **Decide** (`rules.py`). One picture never decides. A rule must agree in most of the last pictures, about one second.

| Rule | How it decides |
| --- | --- |
| No helmet | A bare head on a motorbike in 8 of 10 pictures, in both looks |
| Triple riding | Over 1.5 seconds: half of the score is my rider model (`training/riders.py`), which looks at the whole bike, half is the third person that two other models count |
| Phone while riding | A phone beside the head, not just anywhere in the picture. Experimental. |
| Wrong side | Nobody draws an arrow. The engine learns from all other vehicles which way they go at each place, then finds who goes against them by more than its own height. At least 5 others must have passed there, and most must agree |
| Overspeed | Distance on the road divided by time. The lane lines give the scale: lanes are 3.5 m wide. An estimate, not a legal measurement. |

Every result waits for an officer. Nothing becomes a fine without a person.

## How good is it?

Tested with `training/test_rules.py` on 36 street clips from Myanmar that no model had seen, 353 motorbikes. The
settings were chosen on 48 other clips.

| | Alerts that were right | Real cases caught |
| --- | --- | --- |
| No helmet, all alerts | 51 of 96 (53%) | 51 of 109 (47%) |
| No helmet, the surest alerts only | 21 of 32 (66%) | |
| Triple riding | 10 of 14 (71%) | 10 of 19 (53%) |
| Triple riding, the surest alerts only | 6 of 7 | |

So the LED board shows only the surest alerts, and an officer sees the rest behind a button. The helmet model learned
from close photos, where it is right 88 times in 100 and finds 83 in 100 (253 test photos). On street video the heads
are small and black helmets look like hair. Triple riding is rare, so this test of it is small.

On close pictures it is much better. On 96 random road camera pictures from Tamil Nadu all 66 "no helmet" marks were right,
and about 9 of 10 bare heads were found (checked by hand). The rider model for close pictures (`riders.pt`, used by `photo.py`)
found 14 of 29 bikes with three people on days it had never seen, with 7 false alarms on 679 other bikes; a photo also counts
as three when three heads are seen. `riders_far.pt` is the same model before the close pictures, and works on video.

Wrong side, tested with `training/test_one_way.py` on four public videos of CATTAC, 20 minutes and 448 riders: 18 of 26
wrong-way riders found, no false alarm. The settings were chosen on two of the videos; in the other two it found 6 of 6.
Seven of the eight misses are in one video (140-6).

## My road test

Five clips that I filmed in Chennai on 20 December 2026 with a phone camera (60 pictures a second, held in the hand).

```
.venv/bin/python engine/street.py            # needs the phone clips, which are too large for this repository
.venv/bin/python engine/street.py --sum      # only the totals, for web/src/content/street.json
```

| File | What it does |
| --- | --- |
| `street.py` | Puts it together: follow, judge, write |
| `ruler.py` | Takes out the shake of the hand, and works out the camera from the wheels and roofs of known cars, so that pixels become metres |
| `closeup.py` | Cuts each near bike out of the phone camera picture, makes it clearer, runs every model on both pictures, and lets up to 12 pictures vote |
| `road_review.json` | What was seen by eye: wrong alerts and misses |

A vehicle near the camera is too large for the vehicle model, which learned from far cameras. So each picture is checked at three sizes.
A head is bare only when the helmet model says so on the original and on the clearer cut-out. Three on a bike needs the head count and the rider model. A phone in a holder does not count.

Result: 273 vehicles, 107 speeds, 1,056 close-ups, 63 plates read, 38 alerts. By eye, 36 of 37 alerts were right, one grey helmet was taken for a bare head,
and the speed alert could not be judged. Missed: 6 bare heads and one group of three. 11 bikes had fewer than three clear pictures. Some limits were set while looking at these clips.
The speed was not compared with a speed gun. The clips are shown as filmed; `BLUR = True` in `street.py` covers faces and plates. No plate is looked up.

## Your own video

Film a road from near (everyone in it must agree), then:

```
mkdir -p data/raw/my_videos            # put the video there as street.mp4
cp engine/register.example.json engine/register.json    # write your own number plates and made-up dates in it
.venv/bin/python engine/run.py street-test
```

It becomes the first video on the Live page. Plates in the register are read and shown, and their papers are checked.
Every other plate and every face is blurred. The video, the register and the result stay on your computer.

## Files

| File | What it is |
| --- | --- |
| `clips.json` | The clips: where the video is, credit, speed limit for the demo, lane lines |
| `see.py` | Runs the models and takes out the movement of the camera |
| `rules.py` | The rules, with every threshold at the top |
| `photo.py` | Checks one photo with the same models as the page "Test a picture" |
| `plates.py` | Reads the plates in your own video, several pictures must agree |
| `run.py` | Puts it together and writes the files |
| `demo/mandalay.mp4` | Sample video: three clips of the HELMET dataset, joined |
| `cache/` | What the models saw, so that rules can be changed quickly. Not in git. |

## Credits

| What | From | Licence |
| --- | --- | --- |
| Sample video | [HELMET dataset](https://osf.io/4pwj8/), Lin, Deng, Albers and Siebert (2020), clips Mandalay_1_83, 139 and 105 | CC BY 4.0 |
| Mumbai video | sharmavinnu0 on [Pixabay](https://pixabay.com/videos/id-120678/) | Pixabay Content License |
| Crash pictures | [Accident Detection From CCTV Footage](https://www.kaggle.com/datasets/ckay16/accident-detection-from-cctv-footage), Charan Kumar, frames from YouTube videos | Pictures belong to their original authors |
| Vehicles | UVH-26, YOLO11-S trained on Indian CCTV | Apache-2.0 |
| People | YOLO11-M, Ultralytics | AGPL-3.0 |
| Faces, only to blur them | YuNet, OpenCV Zoo | MIT |
| Helmets, phones, plates | Trained for this project, see [`../docs/TRAINING.md`](../docs/TRAINING.md) | |
