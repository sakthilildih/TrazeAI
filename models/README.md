# The AI models

| File | Finds | Kind | Made by |
| --- | --- | --- | --- |
| `trained/helmet.pt` | Bare heads and helmets | YOLO11s detector, 640 | Me |
| `trained/riders_far.pt` | Three on a bike | YOLO11s classifier, 224 | Me |
| `trained/phone.pt` | Phone in use | YOLO11s detector, 480 | Me |
| `trained/plate.pt` | Number plate | YOLO11s detector, 640 | Me |
| `trained/crash.pt` | Crash | YOLO11s classifier, 224 | Me |
| `uvh26/` | 14 kinds of Indian vehicles | YOLO11s | IISc, UVH-26, Apache 2.0 |
| `yolo/yolo11m.pt` | People | YOLO11m | Ultralytics, AGPL-3.0 |
| `yunet/` | Faces, only to blur them | YuNet | OpenCV Zoo, MIT |

My five models are in this repository. `start.bat` and `start.sh` get the three ready-made ones (about 100 MB) and check
every file. By hand: `python scripts/get_models.py`.

Small copies for the browser are in [`web/public/vision`](../web/public/vision). How I trained them: [docs/TRAINING.md](../docs/TRAINING.md).
