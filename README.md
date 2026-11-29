# Road Pothole Detection

Surveys road damage from a moving car: a phone on the dashboard streams the road, a YOLOv8 model spots potholes, and each one is logged with the time, its size in the frame and the GPS position, ready to export for a road maintenance team. On 133 held out photos with 348 potholes the model scores mAP50 0.789 with 72% recall, so roughly one pothole in four is missed.

## Live Demo

https://qasim00760.github.io/road-pothole-detection/

## Tech Stack

TypeScript, React, Vite, Node.js, ONNX Runtime Web (WebGPU and WebAssembly), Vitest, Python, Ultralytics YOLOv8, ONNX, GitHub Pages, GitHub Actions

## Getting Started

Web app (Node.js 20 or newer):

```bash
git clone https://github.com/Qasim00760/road-pothole-detection.git
cd road-pothole-detection/web
npm install
npm run dev
```

Open http://localhost:5173/road-pothole-detection/. The live survey needs camera and location permission, which browsers only give on localhost or HTTPS. `npm test` runs the unit tests and `npm run build` writes the production site to `web/dist`.

Retrain or export the model (Python 3.10 or newer) after downloading a Pascal VOC pothole dataset into `raw_dataset/`:

```bash
pip install -r training/requirements.txt
python training/prepare_dataset.py
python training/train.py
python training/evaluate_and_export.py --data data.yaml
```

The model was trained on 532 photos from a public Kaggle pothole dataset of 665 road photos and tested on the other 133.

## Environment Variables

None. The app has no backend and uses no API keys; the survey log is stored in the browser. `.env.example` is included and explains this.

## Screenshots

![Live survey logging potholes from a camera feed](docs/screenshots/live-survey.jpg)

![Photo mode with potholes graded by size](docs/screenshots/photo-mode.jpg)

## Project Structure

```
web/          React app: detector worker, live camera, size grading, survey log and tests
training/     dataset preparation, training, evaluation and export scripts
models/       trained weights
docs/         screenshots
.github/      workflow that tests, builds and deploys to GitHub Pages on every push
```
