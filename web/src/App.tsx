import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useDetector } from "./detector/useDetector";
import type { Detection } from "./detector/types";
import { sizeOf } from "./detector/geometry";
import { Stage, type StageHandle, SIZE_COLORS } from "./components/Stage";
import { LiveCamera } from "./components/LiveCamera";
import { load, mapsLink, save, summarise, toCsv, type SurveyEntry } from "./survey";
import { SAMPLES } from "./samples";

const REPO = "https://github.com/Qasim00760/road-pothole-detection";
const fmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "medium" });

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This file could not be opened as an image. Try a JPG, PNG or WebP."));
    img.src = src;
  });
}

function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

export default function App() {
  const { status, detect } = useDetector();
  const stage = useRef<StageHandle>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<"photo" | "live">("photo");
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [name, setName] = useState("");
  const [all, setAll] = useState<Detection[] | null>(null);
  const [ms, setMs] = useState<number | null>(null);
  const [conf, setConf] = useState(0.35);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [log, setLog] = useState<SurveyEntry[]>(load);

  useEffect(() => save(log), [log]);

  const detections = useMemo(() => all?.filter((d) => d.score >= conf) ?? [], [all, conf]);
  const summary = useMemo(() => (image ? summarise(detections, image.naturalWidth, image.naturalHeight) : null), [detections, image]);

  const run = useCallback(async (blob: Blob, label: string) => {
    setError(""); setBusy(true); setAll(null); setMs(null); setName(label);
    try {
      setImage(await loadImage(URL.createObjectURL(blob)));
      const r = await detect(blob, 0.15);
      setAll(r.detections); setMs(r.ms);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [detect]);

  const runSample = useCallback(async (file: string, label: string) => {
    run(await (await fetch(`${import.meta.env.BASE_URL}samples/${file}`)).blob(), label);
  }, [run]);

  const onFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    if (!f.type.startsWith("image/")) { setError(`${f.name} is not an image. Upload a JPG, PNG or WebP photo.`); return; }
    setMode("photo");
    run(f, f.name);
  };

  useEffect(() => {
    if (status.state === "ready" && !image && !busy) runSample(SAMPLES[0].file, SAMPLES[0].label);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.state]);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => onFiles(e.clipboardData?.files ?? null);
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const ready = status.state === "ready";
  const total = log.reduce((n, e) => n + e.potholes, 0);

  return (
    <>
      <header className="top">
        <a className="brand" href={import.meta.env.BASE_URL}>
          <span className="brand-mark" aria-hidden="true" />
          <span>Road Pothole Detection</span>
        </a>
        <nav className="top-nav">
          <a href="#survey">Survey log</a>
          <a href="#how">How it works</a>
          <a href={REPO}>Source code</a>
        </nav>
      </header>

      <main>
        <section className="intro">
          <h1>Survey road damage from a moving car.</h1>
          <p>
            A YOLOv8 model spots potholes in a dashboard camera feed or a photo. Each one is logged with the time,
            its size in the frame and the GPS position, ready to hand to a road maintenance team.
          </p>
        </section>

        <div className="tabs" role="tablist" aria-label="Input">
          <button role="tab" aria-selected={mode === "photo"} className={mode === "photo" ? "is-on" : ""} onClick={() => setMode("photo")}>Photo</button>
          <button role="tab" aria-selected={mode === "live"} className={mode === "live" ? "is-on" : ""} onClick={() => setMode("live")} disabled={!ready}>Live survey</button>
          {status.state === "ready" && <span className="backend">Running on {status.backend === "webgpu" ? "the GPU (WebGPU)" : "the CPU (WebAssembly)"}</span>}
        </div>

        <section className="workspace" aria-label="Detector">
          {mode === "live" && status.state === "ready" ? (
            <div className="drop live-wrap">
              <LiveCamera detect={detect} conf={conf} backend={status.backend} onLog={(e) => setLog((l) => [e, ...l])} />
            </div>
          ) : (
            <div className={`drop${image ? "" : " is-empty"}`} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); onFiles(e.dataTransfer.files); }}>
              {image ? (
                <Stage ref={stage} image={image} detections={detections} busy={busy} />
              ) : (
                <div className="drop-empty">
                  {status.state === "loading" && (
                    <>
                      <p>Loading the model, {Math.round(status.progress * 100)}%</p>
                      <div className="load-bar"><span style={{ width: `${status.progress * 100}%` }} /></div>
                    </>
                  )}
                  {status.state === "error" && <p>The model could not load: {status.message}. Refresh the page to try again.</p>}
                </div>
              )}
            </div>
          )}

          <aside className="panel" aria-live="polite">
            {mode === "photo" ? (
              <>
                <div className="count">
                  <strong>{summary && all ? summary.potholes : "–"}</strong>
                  <span>{summary?.potholes === 1 ? "pothole" : "potholes"} found</span>
                </div>
                <ul className="sizes">
                  {(["large", "medium", "small"] as const).map((s) => (
                    <li key={s}>
                      <i style={{ background: SIZE_COLORS[s] }} />
                      <span>{s[0].toUpperCase() + s.slice(1)}</span>
                      <b>{summary && all ? summary.sizes[s] : "–"}</b>
                    </li>
                  ))}
                </ul>
                <p className="small muted">Size is the share of the frame a pothole covers: large is 8% or more, medium 2 to 8%, small under 2%. It depends on how close the camera was.</p>
                {image && all && (
                  <ol className="plist">
                    {[...detections].sort((a, b) => b.w * b.h - a.w * a.h).map((d, i) => (
                      <li key={i}>
                        <span>Pothole {i + 1}</span>
                        <span className={`tag ${sizeOf(d, image.naturalWidth, image.naturalHeight)}`}>{sizeOf(d, image.naturalWidth, image.naturalHeight)}</span>
                        <span className="muted">{Math.round(d.score * 100)}% sure</span>
                      </li>
                    ))}
                  </ol>
                )}
                <button
                  className="btn block"
                  disabled={!image || !all || busy || !summary?.potholes}
                  onClick={() => {
                    const c = document.createElement("canvas");
                    const s = Math.min(1, 480 / image!.naturalWidth);
                    c.width = Math.round(image!.naturalWidth * s); c.height = Math.round(image!.naturalHeight * s);
                    const ctx = c.getContext("2d")!; ctx.drawImage(stage.current ? (document.querySelector(".stage-canvas") as HTMLCanvasElement) : image!, 0, 0, c.width, c.height);
                    setLog((l) => [{ id: `${Date.now()}`, time: new Date().toISOString(), ...summary!, lat: null, lon: null, accuracy: null, thumb: c.toDataURL("image/jpeg", 0.7) }, ...l]);
                  }}
                >
                  Add to survey log
                </button>
              </>
            ) : (
              <p className="panel-note">Potholes are logged automatically while the survey runs. Entries appear in the survey log below, with a map link when GPS is available.</p>
            )}
          </aside>

          <div className="controls">
            <div className="row">
              <button className="btn primary" onClick={() => fileInput.current?.click()} disabled={!ready || busy}>Upload a photo</button>
              <input ref={fileInput} type="file" accept="image/*" hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
              <button className="btn" onClick={async () => { const b = await stage.current?.exportPng(); if (b) download("potholes.png", b); }} disabled={mode !== "photo" || !all || busy}>Download result</button>
              <span className="file-name">{busy ? "Scanning…" : mode === "photo" ? `${name}${ms !== null ? `, ${Math.round(ms)} ms` : ""}` : ""}</span>
            </div>
            <label className="slider">
              <span>Minimum confidence <output>{Math.round(conf * 100)}%</output></span>
              <input type="range" min={0.15} max={0.9} step={0.05} value={conf} onChange={(e) => setConf(Number(e.target.value))} />
            </label>
            {error && <p className="error" role="alert">{error}</p>}
          </div>
        </section>

        <section className="samples" aria-labelledby="samples-title">
          <h2 id="samples-title">Try a road the model has not seen</h2>
          <ul>
            {SAMPLES.map((s) => (
              <li key={s.file}>
                <button className={mode === "photo" && name === s.label ? "is-active" : ""} onClick={() => { setMode("photo"); runSample(s.file, s.label); }} disabled={!ready || busy}>
                  <img src={`${import.meta.env.BASE_URL}samples/${s.file}`} alt="" loading="lazy" />
                  <span>{s.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section id="survey" className="survey">
          <div className="survey-head">
            <div>
              <h2>Survey log</h2>
              <p className="muted">{log.length ? `${log.length} entries, ${total} potholes. Saved in this browser.` : "Run a live survey, or add a photo result, to start the log."}</p>
            </div>
            <div className="row">
              <button className="btn" disabled={!log.length} onClick={() => download("pothole-survey.csv", new Blob([toCsv(log)], { type: "text/csv" }))}>Export CSV</button>
              <button className="btn subtle" disabled={!log.length} onClick={() => { if (confirm("Delete every survey entry saved in this browser?")) setLog([]); }}>Clear log</button>
            </div>
          </div>
          {log.length > 0 && (
            <ul className="entries">
              {log.map((e) => {
                const link = mapsLink(e);
                return (
                  <li key={e.id}>
                    <img src={e.thumb} alt={`Logged frame with ${e.potholes} potholes`} />
                    <div>
                      <p className="entry-n">{e.potholes} {e.potholes === 1 ? "pothole" : "potholes"}</p>
                      <p className="small muted">{fmt.format(new Date(e.time))}</p>
                      <p className="small">{e.sizes.large} large, {e.sizes.medium} medium, {e.sizes.small} small</p>
                      {link ? <a className="small" href={link} target="_blank" rel="noreferrer">Open location in Google Maps</a> : <p className="small muted">No location</p>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section id="how" className="how">
          <h2>How it works</h2>
          <ol>
            <li><h3>Capture</h3><p>A phone on the dashboard streams the road through the browser camera; GPS runs alongside it.</p></li>
            <li><h3>Detect</h3><p>A YOLOv8 nano model, run with ONNX Runtime Web on the GPU or CPU, outlines each pothole in the frame.</p></li>
            <li><h3>Log</h3><p>A pothole stays in view for several frames, so the same spot is logged at most once every 3 seconds unless more potholes appear.</p></li>
            <li><h3>Report</h3><p>The log exports to CSV with time, size counts and coordinates, and each entry links to its spot on the map.</p></li>
          </ol>
        </section>

        <section className="model">
          <h2>About the model</h2>
          <div className="model-grid">
            <div>
              <p>YOLOv8n fine-tuned for 50 epochs on 532 road photos with pothole outlines, and tested on 133 photos it did not train on, which contain 348 potholes.</p>
              <p className="muted">Recall is 72%, so roughly one pothole in four is missed, mostly small or shallow ones and those far from the camera. Water-filled potholes and shadows can confuse it. The photos are mostly daytime and close range, so night driving and dashcam angles are less reliable.</p>
            </div>
            <table>
              <caption>Results on the 133 test photos</caption>
              <tbody>
                <tr><th scope="row">mAP at IoU 0.5</th><td>0.789</td></tr>
                <tr><th scope="row">mAP at IoU 0.5 to 0.95</th><td>0.491</td></tr>
                <tr><th scope="row">Precision</th><td>82.5%</td></tr>
                <tr><th scope="row">Recall</th><td>71.7%</td></tr>
                <tr><th scope="row">Model size</th><td>3.0M parameters, 12 MB ONNX</td></tr>
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <footer className="foot">
        <span>Built by Muhammad Qasim</span>
        <a href={REPO}>GitHub</a>
        <a href="https://qasim.devsil.com">Portfolio</a>
      </footer>
    </>
  );
}
