"""Gets the three ready-made models (about 100 MB) and checks that each file is the right one.
My own five models are already in models/trained."""
import hashlib
import sys
import urllib.request
from pathlib import Path

MODELS = Path(__file__).resolve().parent.parent / "models"
FILES = [
    ("yolo/yolo11m.pt", "d5ffc1a674953a08e11a8d21e022781b1b23a19b730afc309290bd9fb5305b95",
     "https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11m.pt"),
    ("uvh26/UVH-26-MV-YOLOv11-S.pt", "12dbeb8f6fa207d19446fa652fc4313359fbec267027c8c01641004dcf1d0150",
     "https://huggingface.co/iisc-aim/UVH-26/resolve/main/weights/YOLOv11-S/UVH-26-MV-YOLOv11-S.pt"),
    ("yunet/face_detection_yunet_2023mar.onnx", "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
     "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx"),
]


def get():
    for name, sha, link in FILES:
        path = MODELS / name
        if not path.exists():
            print(f"    getting {name}", flush=True)
            path.parent.mkdir(parents=True, exist_ok=True)
            part = path.with_name(path.name + ".part")
            with urllib.request.urlopen(link, timeout=60) as r, part.open("wb") as f:
                while block := r.read(1 << 20):
                    f.write(block)
            if hashlib.sha256(part.read_bytes()).hexdigest() != sha:
                part.unlink()
                sys.exit(f"WRONG FILE {name}: the download broke. Please try again.")
            part.replace(path)
        elif hashlib.sha256(path.read_bytes()).hexdigest() != sha:
            sys.exit(f"WRONG FILE {name}: delete it and try again.")
        print(f"    ok  {name}", flush=True)


if __name__ == "__main__":
    get()
