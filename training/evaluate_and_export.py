"""Evaluate the trained model on the validation split and export it for the web app.

    python training/evaluate_and_export.py --data data.yaml

Prints mAP, precision and recall on the validation images and writes
web/public/models/pothole-yolov8n.onnx.
"""

import argparse
import shutil
from pathlib import Path

from ultralytics import YOLO

ROOT = Path(__file__).resolve().parents[1]


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--data", default="data.yaml", help="YOLO data file made by prepare_dataset.py")
    args = p.parse_args()

    model = YOLO(str(ROOT / "models/pothole-yolov8n.pt"))
    m = model.val(data=args.data, split="val", imgsz=640, plots=False)
    print(f"mAP50 {m.box.map50:.3f}  mAP50-95 {m.box.map:.3f}  precision {m.box.mp:.3f}  recall {m.box.mr:.3f}")

    onnx = Path(model.export(format="onnx", imgsz=640, opset=12, simplify=False))
    dest = ROOT / "web/public/models/pothole-yolov8n.onnx"
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy(onnx, dest)
    print("exported", dest)


if __name__ == "__main__":
    main()
