import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { Detection } from "../detector/types";
import { sizeOf, type Size } from "../detector/geometry";

export const SIZE_COLORS: Record<Size, string> = { small: "#ffd23f", medium: "#ff8a1f", large: "#e5383b" };

interface Props { image: HTMLImageElement | null; detections: Detection[]; busy: boolean }
export interface StageHandle { exportPng(): Promise<Blob | null> }

/** Draw pothole boxes, coloured by size; also used for the live camera overlay. */
export function drawBoxes(ctx: CanvasRenderingContext2D, dets: Detection[], w: number, h: number) {
  const line = Math.max(2, Math.round(Math.max(w, h) / 260));
  const font = Math.max(12, Math.round(Math.max(w, h) / 40));
  ctx.font = `700 ${font}px Overpass, sans-serif`;
  for (const d of dets) {
    const c = SIZE_COLORS[sizeOf(d, w, h)];
    ctx.strokeStyle = c;
    ctx.lineWidth = line;
    ctx.strokeRect(d.x, d.y, d.w, d.h);
    const label = `${Math.round(d.score * 100)}%`;
    const tw = ctx.measureText(label).width + font * 0.6;
    const ty = d.y - font * 1.3 < 0 ? d.y + d.h : d.y - font * 1.3;
    ctx.fillStyle = c;
    ctx.fillRect(d.x, ty, tw, font * 1.3);
    ctx.fillStyle = "#1b1d1f";
    ctx.fillText(label, d.x + font * 0.3, ty + font * 0.98);
  }
}

export const Stage = forwardRef<StageHandle, Props>(function Stage({ image, detections, busy }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !image) return;
    ctx.canvas.width = image.naturalWidth;
    ctx.canvas.height = image.naturalHeight;
    ctx.drawImage(image, 0, 0);
    drawBoxes(ctx, detections, image.naturalWidth, image.naturalHeight);
  }, [image, detections]);
  useImperativeHandle(ref, () => ({
    exportPng: () => new Promise((resolve) => (canvas.current ? canvas.current.toBlob(resolve, "image/png") : resolve(null))),
  }));
  return (
    <div className="stage" aria-busy={busy}>
      <canvas ref={canvas} className="stage-canvas" role="img" aria-label="Road photo with detected potholes outlined" />
      {busy && <div className="stage-scan" aria-hidden="true" />}
    </div>
  );
});
