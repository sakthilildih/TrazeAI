"""Puts a trained model in web/public/vision, so the browser can run it (page "Test a picture").

    .venv/bin/python training/to_web.py riders 224
    .venv/bin/python training/to_web.py helmet 640

Writes three files: the graph (.onnx), the weights as 8-bit numbers with one scale per channel (.bin) and a list that says
where each weight is (.json). The browser and engine/photo.py make 32-bit numbers of them again.
"""
import json
import sys
import tempfile
from pathlib import Path

import numpy as np
import onnx
from onnx import numpy_helper
from ultralytics import YOLO

ROOT = Path(__file__).resolve().parent.parent


def pack(src, dst):
    m = onnx.load(str(src))
    m.ir_version = min(m.ir_version, 10)
    blob, table, at = bytearray(), [], 0
    for w in m.graph.initializer:
        a = numpy_helper.to_array(w)
        if a.dtype != np.float32 or a.size < 1024:
            continue
        blob += b"\0" * (-len(blob) % 4)
        if a.ndim >= 2:
            flat = a.reshape(a.shape[0], -1)
            scale = np.abs(flat).max(1) / 127
            scale[scale == 0] = 1
            table.append([a.size, a.shape[0], len(blob)])
            blob += scale.astype("<f4").tobytes() + np.round(flat / scale[:, None]).astype(np.int8).tobytes()
        else:
            table.append([a.size, 0, len(blob)])
            blob += a.astype("<f4").tobytes()
        w.ClearField("raw_data")
        w.ClearField("float_data")
        w.data_location = onnx.TensorProto.EXTERNAL
        for k, v in (("location", "w"), ("offset", str(at)), ("length", str(4 * a.size))):
            e = w.external_data.add()
            e.key, e.value = k, v
        at += 4 * a.size
    dst.with_suffix(".onnx").write_bytes(m.SerializeToString())
    dst.with_suffix(".bin").write_bytes(bytes(blob))
    dst.with_suffix(".json").write_text(json.dumps(dict(bytes=at, tensors=table)))
    print(dst.name, f"{len(blob) / 1e6:.1f} MB")


if __name__ == "__main__":
    name, size = sys.argv[1], int(sys.argv[2])
    with tempfile.TemporaryDirectory() as t:
        copy = Path(t) / f"{name}.pt"
        copy.write_bytes((ROOT / f"models/trained/{name}.pt").read_bytes())
        pack(YOLO(copy).export(format="onnx", imgsz=size, opset=17, simplify=True, dynamic=False), ROOT / f"web/public/vision/{name}")
