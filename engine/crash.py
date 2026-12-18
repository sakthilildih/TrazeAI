"""Three real CCTV pictures of a crash for the demo alert, with people and number plates blurred.

    .venv/bin/python engine/crash.py

They come from the Kaggle dataset "Accident Detection From CCTV Footage" by Charan Kumar. Its pictures were taken
from YouTube and still belong to their authors, so they are not in this repository. Without them the website shows a
drawing. The alert itself is staged: the accident model is not good enough yet, see docs/ACCIDENT.md.
"""
import sys

import cv2
import numpy as np

from run import blur
from see import ROOT, Eyes

SOURCE = ROOT / "data/raw/kaggle_cctv_accident/extracted/data"
OUT = ROOT / "web/public/footage/crash"
CROP = (8, 172, 710, 567)  # 16:9, without the black border
# name, picture, extra places to blur: faces and plates that are too small or too strange for the models
PICTURES = (
    ("before", "acc1 (1)", [(172, 352, 198, 380), (455, 545, 515, 567)]),
    ("hit", "acc1 (2)", [(205, 366, 330, 402), (296, 498, 356, 528), (264, 210, 288, 232), (460, 220, 488, 246)]),
    ("down", "acc1 (5)", [(424, 408, 462, 446), (104, 412, 154, 440), (476, 240, 504, 264)]),
)


def main():
    files = {p.stem: p for p in SOURCE.rglob("acc1*.jpg")}
    if not files:
        sys.exit(f"Unpack the Kaggle dataset ckay16/accident-detection-from-cctv-footage into {SOURCE.parent}")
    OUT.mkdir(parents=True, exist_ok=True)
    eyes = Eyes()
    x1, y1, x2, y2 = CROP
    for name, stem, more in PICTURES:
        im = cv2.imread(str(files[stem]))
        heads = [np.array([a, b, c, b + 0.26 * (d - b)]) for a, b, c, d in eyes("people", [im], 1280, 0.1, [0])[0][:, :4]]
        im = blur(im, [(h, "plate") for h in heads] + [(np.float32(b), "plate") for b in more])
        big = cv2.resize(im[y1:y2, x1:x2], (1280, 720), interpolation=cv2.INTER_LANCZOS4)
        cv2.imwrite(str(OUT / f"{name}.jpg"), big, [cv2.IMWRITE_JPEG_QUALITY, 90])
    print(f"3 pictures in {OUT}")


if __name__ == "__main__":
    main()
