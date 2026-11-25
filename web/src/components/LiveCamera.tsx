import { useEffect, useRef, useState } from "react";
import type { Detection } from "../detector/types";
import { shouldLog, summarise, type SurveyEntry } from "../survey";
import { drawBoxes } from "./Stage";

interface Props {
  detect: (source: ImageBitmapSource, conf: number) => Promise<{ detections: Detection[]; ms: number }>;
  conf: number;
  backend: "webgpu" | "wasm";
  onLog: (entry: SurveyEntry) => void;
}

type CamState = "off" | "starting" | "on" | "denied" | "unavailable";
type Fix = { lat: number; lon: number; accuracy: number } | null;

export function LiveCamera({ detect, conf, backend, onLog }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const geoWatch = useRef<number | null>(null);
  const fix = useRef<Fix>(null);
  const last = useRef<{ time: number; potholes: number } | null>(null);
  const [cam, setCam] = useState<CamState>("off");
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [gps, setGps] = useState<"off" | "waiting" | "on" | "denied">("off");
  const [logging, setLogging] = useState(true);
  const [stats, setStats] = useState({ ms: 0, now: 0, logged: 0 });
  const settings = useRef({ conf, logging });
  settings.current = { conf, logging };

  const stop = () => {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (geoWatch.current !== null) navigator.geolocation.clearWatch(geoWatch.current);
    geoWatch.current = null;
    setCam("off");
  };

  const startGps = () => {
    if (!("geolocation" in navigator)) { setGps("denied"); return; }
    setGps("waiting");
    geoWatch.current = navigator.geolocation.watchPosition(
      (p) => { fix.current = { lat: p.coords.latitude, lon: p.coords.longitude, accuracy: p.coords.accuracy }; setGps("on"); },
      () => setGps("denied"),
      { enableHighAccuracy: true, maximumAge: 5000 },
    );
  };

  const start = async (mode = facing) => {
    stop();
    if (!navigator.mediaDevices?.getUserMedia) { setCam("unavailable"); return; }
    setCam("starting");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      stream.current = s;
      video.current!.srcObject = s;
      await video.current!.play();
      setCam("on");
      startGps();
    } catch (e) {
      setCam((e as DOMException).name === "NotAllowedError" ? "denied" : "unavailable");
    }
  };

  const snapshot = (dets: Detection[]): string => {
    const v = video.current!;
    const scale = Math.min(1, 480 / v.videoWidth);
    const c = document.createElement("canvas");
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    const ctx = c.getContext("2d")!;
    ctx.scale(scale, scale);
    ctx.drawImage(v, 0, 0);
    drawBoxes(ctx, dets, v.videoWidth, v.videoHeight);
    return c.toDataURL("image/jpeg", 0.7);
  };

  // one frame at a time, so a slow device never queues up work
  useEffect(() => {
    if (cam !== "on") return;
    let alive = true;
    (async () => {
      while (alive && video.current && video.current.readyState >= 2) {
        const v = video.current;
        try {
          const { detections, ms } = await detect(v, 0.15);
          if (!alive) break;
          const shown = detections.filter((d) => d.score >= settings.current.conf);
          const ctx = overlay.current?.getContext("2d");
          if (ctx) {
            ctx.canvas.width = v.videoWidth;
            ctx.canvas.height = v.videoHeight;
            ctx.clearRect(0, 0, v.videoWidth, v.videoHeight);
            drawBoxes(ctx, shown, v.videoWidth, v.videoHeight);
          }
          const now = Date.now();
          let logged = 0;
          if (settings.current.logging && shouldLog(last.current, now, shown.length)) {
            const f = fix.current;
            onLog({
              id: `${now}`,
              time: new Date(now).toISOString(),
              ...summarise(shown, v.videoWidth, v.videoHeight),
              lat: f?.lat ?? null, lon: f?.lon ?? null, accuracy: f?.accuracy ?? null,
              thumb: snapshot(shown),
            });
            last.current = { time: now, potholes: shown.length };
            logged = 1;
          }
          setStats((s) => ({ ms, now: shown.length, logged: s.logged + logged }));
        } catch {
          await new Promise((r) => setTimeout(r, 500));
        }
      }
    })();
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cam, detect]);

  useEffect(() => stop, []);

  const fps = stats.ms ? 1000 / stats.ms : 0;
  return (
    <div className="live">
      <div className="live-view">
        <div className={`live-frame${cam === "on" ? "" : " is-hidden"}`}>
          <video ref={video} playsInline muted />
          <canvas ref={overlay} className="live-overlay" aria-hidden="true" />
        </div>
        {cam !== "on" && (
          <div className="live-off">
            {cam === "off" && <p>Mount a phone on the dashboard facing the road. Each pothole the camera passes is logged with the time and GPS position.</p>}
            {cam === "starting" && <p>Waiting for camera permission…</p>}
            {cam === "denied" && <p>Camera access was blocked. Allow the camera for this site in your browser settings, then start again.</p>}
            {cam === "unavailable" && <p>No camera was found, or this browser cannot share it. Use a photo instead.</p>}
            <button className="btn primary" onClick={() => start()}>Start survey</button>
          </div>
        )}
        {cam === "on" && (
          <div className="live-hud">
            <span className="live-dot" aria-hidden="true" /> Recording
            <span>{stats.now} in view</span>
            <span>{stats.logged} logged</span>
            <span>{fps >= 1 ? `${fps.toFixed(1)} scans/s` : `one scan every ${(stats.ms / 1000).toFixed(1)} s`}</span>
          </div>
        )}
      </div>
      {cam === "on" && (
        <div className="row live-controls">
          <label className="check">
            <input type="checkbox" checked={logging} onChange={(e) => setLogging(e.target.checked)} />
            Log potholes automatically
          </label>
          <span className="gps">
            {gps === "on" && fix.current && `GPS on, accurate to ${Math.round(fix.current.accuracy)} m`}
            {gps === "waiting" && "Waiting for GPS…"}
            {gps === "denied" && "No GPS: entries are logged without a location"}
          </span>
          <button className="btn ghost" onClick={() => { const f = facing === "environment" ? "user" : "environment"; setFacing(f); start(f); }}>Switch camera</button>
          <button className="btn ghost" onClick={stop}>Stop survey</button>
        </div>
      )}
      {backend === "wasm" && (
        <p className="small note">This browser has no WebGPU, so the model runs on the CPU. The pothole model is small, so live scanning still works, just slower.</p>
      )}
    </div>
  );
}
