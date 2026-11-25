# Road Pothole Detection

A road survey tool. Mount a phone on the dashboard and drive: a YOLOv8 model
spots potholes in the camera feed and logs each one with the time, its size in
the frame and the GPS position. The log exports to CSV and every entry links to
its spot on Google Maps, so it can go straight to a road maintenance team.
Single photos work too. Everything runs in the browser.

**Live demo:** https://mq-road-pothole-detection.netlify.app/

![Live survey logging potholes from a camera feed](docs/images/live-survey.jpg)

## What it does

- **Live survey:** detection boxes over the camera feed, automatic logging with GPS, switch between front and back cameras
- **Photo mode:** upload, drag and drop, or paste a photo; potholes are counted and graded small, medium or large
- **Survey log:** thumbnail with boxes, time, size counts and a Google Maps link per entry; CSV export; saved in the browser
- Confidence slider that filters results without running the model again

A pothole stays in view for several frames while driving past it, so the same
spot is logged at most once every 3 seconds, unless more potholes come into view.

## Results

YOLOv8n fine-tuned for 50 epochs on 532 photos and tested on 133 held-out
photos containing 348 potholes:

| Metric | Value |
|---|---|
| mAP at IoU 0.5 | 0.789 |
| mAP at IoU 0.5 to 0.95 | 0.491 |
| Precision | 0.825 |
| Recall | 0.717 |

These were re-checked by running the saved weights on the validation split; the
training and validation images share no duplicates. The per-epoch training log
is in `training/results.csv`.

A recall of 0.72 means roughly one pothole in four is missed, mostly small or
shallow ones and those far from the camera.

![Photo mode with potholes graded by size](docs/images/photo-mode.jpg)

## How it works

1. Camera frames, or an uploaded photo, are letterboxed to 640 x 640 the same way Ultralytics does it.
2. The model (12 MB ONNX) runs in a Web Worker with ONNX Runtime Web: on the GPU through WebGPU where the browser has it, otherwise WebAssembly on the CPU. On a laptop CPU it manages about 2 to 3 frames a second.
3. The worker takes one frame at a time and the next frame is sent only when the last result is back, so a slow phone never builds up a queue.
4. Boxes are decoded, filtered with non-maximum suppression, and graded by the share of the frame they cover: large at 8% or more, medium 2 to 8%, small under 2%. That is a rough guide that depends on camera distance, not a measurement.
5. GPS comes from the browser Geolocation API, watched for the whole survey.

## Data

The model was trained on a public Kaggle pothole data set of 665 road photos
with Pascal VOC box annotations, split 80/20 at random. The images are not
included here; `training/prepare_dataset.py` converts the VOC files to YOLO
format and makes the split.

## Project structure

```
road-pothole-detection/
├── models/pothole-yolov8n.pt          # trained weights
├── training/
│   ├── prepare_dataset.py             # Pascal VOC to YOLO, 80/20 split
│   ├── train.py                       # YOLOv8n fine-tuning
│   ├── evaluate_and_export.py         # validation metrics and ONNX export
│   └── results.csv                    # per-epoch training log
├── web/                               # Vite + React + TypeScript app (Node.js)
│   ├── src/detector/                  # worker, letterbox, decoding, NMS, size grading
│   ├── src/components/                # image stage and live camera
│   ├── src/survey.ts                  # log entries, throttling, CSV, map links
│   ├── public/models/                 # pothole-yolov8n.onnx
│   ├── public/samples/                # six validation photos
│   └── tests/                         # Vitest unit tests
├── docs/images/
└── netlify.toml
```

## Run it

```bash
cd web
npm install
npm run dev      # local server; camera and GPS need localhost or HTTPS
npm test
npm run build
```

Retrain or re-export:

```bash
pip install -r training/requirements.txt
python training/prepare_dataset.py
python training/train.py
python training/evaluate_and_export.py --data data.yaml
```

## Limitations

- Trained mostly on daytime, close-range photos; night driving, rain and low dashcam angles are less reliable.
- Water-filled potholes and dark shadows are sometimes confused.
- Size grading uses the share of the frame, so the same pothole looks larger when the camera is closer.
- The log lives in the browser's local storage; there is no shared server database.

## Tech stack

Python, Ultralytics YOLOv8, PyTorch, ONNX, ONNX Runtime Web (WebGPU and WebAssembly), TypeScript, React, Vite, Vitest, Node.js, MediaDevices and Geolocation APIs, Netlify
