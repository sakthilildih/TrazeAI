"""Fine-tune YOLO11s on the TRAZEAI datasets, on this Mac.

  .venv/bin/python training/train.py all              train helmet, then plate, then phone
  .venv/bin/python training/train.py helmet           train one model
  .venv/bin/python training/train.py helmet --test    scores on test photos: normal, rain, fog, night
  .venv/bin/python training/train.py helmet --quick   short check that everything works

If training stops, run the same command again and it continues from the last finished epoch.
Best weights: models/trained/<name>.pt    Charts and logs: runs/<name>/
"""
import os

os.environ.setdefault("YOLO_OFFLINE", "true")  # no usage reports, no surprise downloads

import argparse
import csv
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import torch
from ultralytics.data.dataset import YOLODataset
from ultralytics.engine import trainer as engine
from ultralytics.models.yolo.detect import DetectionTrainer, DetectionValidator

sys.path.insert(0, str(Path(__file__).resolve().parent))
from weather import EFFECTS, Weather  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
RUNS, DATA, TRAINED = ROOT / "runs", ROOT / "data/processed", ROOT / "models/trained"
YOLO11S = ROOT / "models/yolo/yolo11s.pt"
WORKERS = 6

MODELS = {
    "helmet": dict(epochs=100, imgsz=640, batch=8, scale=0.7),
    "plate": dict(epochs=30, imgsz=512, batch=12),
    "phone": dict(epochs=25, imgsz=480, batch=16),
    "triple_riding": dict(epochs=40, imgsz=640, batch=8),  # optional: only if counting heads is not good enough
}
ALL = ("helmet", "plate", "phone")

# Ultralytics allows half precision (bf16) only on NVIDIA cards. Apple GPUs can do it too, and train faster with it.
engine.autocast = lambda on, device="mps": torch.autocast(device, dtype=torch.bfloat16, enabled=bool(on))


class WeatherBoxes(YOLODataset):
    """Changes each photo before photos are joined into mosaics. The boxes stay where they are."""
    weather = None

    def get_image_and_label(self, index, full=False):
        label = super().get_image_and_label(index, full)
        label["img"] = self.weather(label["img"])
        return label


def add_weather(data, weather):
    data.__class__, data.weather = WeatherBoxes, weather
    return data


class Trainer(DetectionTrainer):
    """Adds weather to training photos and loads them in background processes.

    Ultralytics loads photos one by one on a Mac, which leaves the GPU waiting.
    """

    def get_dataloader(self, dataset_path, batch_size=16, rank=0, mode="train"):
        self.args.workers = WORKERS if mode == "train" else 1
        return super().get_dataloader(dataset_path, batch_size, rank, mode)

    def build_dataset(self, img_path, mode="train", batch=None):
        data = super().build_dataset(img_path, mode, batch)
        return add_weather(data, Weather()) if mode == "train" else data


class OneEffect:
    """Puts one effect on every test photo, the same way each time."""

    def __init__(self, name):
        self.effect, self.rng = EFFECTS[name], np.random.default_rng(0)

    def __call__(self, im):
        return self.effect(im, self.rng)


def newest_run(name):
    """Last checkpoint of the latest run called name, name2, name-2 ..."""
    found = [p for p in RUNS.glob(f"{name}*/weights/last.pt") if p.parts[-3].rstrip("-0123456789") == name]
    return max(found, key=lambda p: p.stat().st_mtime, default=None)


def keep(name, best):
    TRAINED.mkdir(parents=True, exist_ok=True)
    shutil.copy(best, TRAINED / f"{name}.pt")


def train(name, a):
    args = dict(MODELS[name], model=str(YOLO11S), data=str(DATA / name / "data.yaml"), project=str(RUNS), name=name,
                device="mps", amp="bf16", cos_lr=True, patience=30)
    args |= {k: getattr(a, k) for k in ("epochs", "batch") if getattr(a, k)}
    if a.quick:
        photos = len(list((DATA / name / "images/train").iterdir()))
        Trainer(overrides=args | dict(epochs=1, fraction=min(1, 400 / photos), name="quick", exist_ok=True)).train()
        return print(f"\n{name}: the whole chain works. The scores of one short pass mean little.")
    last = newest_run(name)
    if last and not a.again:
        if torch.load(last, map_location="cpu", weights_only=False)["epoch"] < 0:  # set when a run finishes
            if not (TRAINED / f"{name}.pt").exists():
                keep(name, last.with_name("best.pt"))
            return print(f"{name} is already trained: {last.parents[1]}. Add --again to train a new one.")
        print(f"Continuing {last.parents[1]}")
        args = dict(resume=str(last))
    t = Trainer(overrides=args)
    t.train()
    keep(name, t.best)
    test(name)


def test(name):
    """Score the trained model on photos it has never seen. Rain, fog and night are synthetic here."""
    weights, rows = str(TRAINED / f"{name}.pt"), []
    for effect in ("normal", "rain", "fog", "night", "rainy_night", "low_res"):
        v = DetectionValidator(args=dict(
            model=weights, data=str(DATA / name / "data.yaml"), split="test", device="mps", plots=False, batch=16,
            imgsz=MODELS[name]["imgsz"], project=str(RUNS / "tests"), name=name, exist_ok=True))
        if effect != "normal":
            build, weather = v.build_dataset, OneEffect(effect)
            v.build_dataset = lambda *x, **k: add_weather(build(*x, **k), weather)
        v(model=weights)
        b = v.metrics.box
        rows.append({"photos": effect, "precision": b.mp, "recall": b.mr, "mAP50": b.map50}
                    | {v.names[c]: b.ap50[i] for i, c in enumerate(b.ap_class_index)})
    with open(RUNS / f"{name}_test.csv", "w", newline="") as f:
        w = csv.DictWriter(f, rows[0])
        w.writeheader()
        w.writerows({k: x if k == "photos" else round(float(x), 3) for k, x in r.items()} for r in rows)
    print(f"\n{name} on test photos (class columns are mAP50)")
    for r in csv.reader(open(RUNS / f"{name}_test.csv")):
        print("  ".join(f"{c:>12}" for c in r))


if __name__ == "__main__":
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("models", nargs="+", choices=[*MODELS, "all"])
    p.add_argument("--epochs", type=int, help="change the number of epochs")
    p.add_argument("--batch", type=int, help="lower this if the Mac runs out of memory")
    p.add_argument("--again", action="store_true", help="start a new run even if one exists")
    p.add_argument("--test", action="store_true", help="only score the trained model")
    p.add_argument("--quick", action="store_true", help="short check, nothing is kept")
    a = p.parse_args()
    names = ALL if "all" in a.models else a.models
    if len(names) > 1:  # a fresh process each, so memory is freed and one failure does not stop the rest
        flags = [x for x in sys.argv[1:] if x not in a.models]
        failed = [n for n in names if subprocess.run([sys.executable, __file__, n, *flags]).returncode]
        sys.exit(f"Failed: {', '.join(failed)}" if failed else 0)
    if a.test:
        test(names[0])
    else:
        if "AC Power" not in subprocess.run(["pmset", "-g", "batt"], capture_output=True, text=True).stdout:
            print("On battery. Plug in the charger before a long run.")
        subprocess.Popen(["caffeinate", "-i", "-w", str(os.getpid())])  # keep the Mac awake until training ends
        train(names[0], a)
