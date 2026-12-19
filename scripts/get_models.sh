#!/bin/bash
# Gets the three ready-made models (about 100 MB) and checks that each file is the right one.
# Our own five models are already in models/trained.
set -eu
cd "$(dirname "$0")/../models"
get() { # folder/file  sha256  link
  mkdir -p "$(dirname "$1")"
  if [ ! -f "$1" ]; then curl -fL --retry 3 --progress-bar -o "$1.part" "$3" && mv "$1.part" "$1"; fi
  [ "$(openssl dgst -sha256 -r "$1" | cut -d' ' -f1)" = "$2" ] && echo "ok  $1" || { echo "WRONG FILE  $1, delete it and try again"; exit 1; }
}
get yolo/yolo11m.pt d5ffc1a674953a08e11a8d21e022781b1b23a19b730afc309290bd9fb5305b95 https://github.com/ultralytics/assets/releases/download/v8.3.0/yolo11m.pt
get uvh26/UVH-26-MV-YOLOv11-S.pt 12dbeb8f6fa207d19446fa652fc4313359fbec267027c8c01641004dcf1d0150 https://huggingface.co/iisc-aim/UVH-26/resolve/main/weights/YOLOv11-S/UVH-26-MV-YOLOv11-S.pt
get yunet/face_detection_yunet_2023mar.onnx 8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4 https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx
