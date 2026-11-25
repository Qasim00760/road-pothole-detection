import type { Detection } from "./detector/types";
import { sizeOf, type Size } from "./detector/geometry";

export interface SurveyEntry {
  id: string;
  time: string;                 // ISO time
  potholes: number;
  sizes: Record<Size, number>;
  lat: number | null;
  lon: number | null;
  accuracy: number | null;      // metres
  thumb: string;                // small JPEG data URL with boxes drawn
}

const KEY = "potholes.survey.v1";

export function summarise(dets: Detection[], w: number, h: number) {
  const sizes: Record<Size, number> = { small: 0, medium: 0, large: 0 };
  for (const d of dets) sizes[sizeOf(d, w, h)]++;
  return { potholes: dets.length, sizes };
}

/**
 * Decide whether a live frame should be logged. A pothole stays in view for several
 * frames while driving past, so log at most once per `gapMs`, unless the new frame
 * shows more potholes than the last logged one.
 */
export function shouldLog(last: { time: number; potholes: number } | null, now: number, potholes: number, gapMs = 3000): boolean {
  if (potholes === 0) return false;
  if (!last) return true;
  return now - last.time >= gapMs || potholes > last.potholes;
}

export function mapsLink(e: SurveyEntry): string | null {
  return e.lat === null || e.lon === null ? null : `https://www.google.com/maps?q=${e.lat.toFixed(6)},${e.lon.toFixed(6)}`;
}

export function toCsv(entries: SurveyEntry[]): string {
  const rows = [["Time", "Potholes", "Small", "Medium", "Large", "Latitude", "Longitude", "GPS accuracy (m)"]];
  for (const e of entries) {
    rows.push([e.time, String(e.potholes), String(e.sizes.small), String(e.sizes.medium), String(e.sizes.large),
      e.lat?.toFixed(6) ?? "", e.lon?.toFixed(6) ?? "", e.accuracy === null ? "" : String(Math.round(e.accuracy))]);
  }
  return rows.map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(",")).join("\n");
}

export function load(): SurveyEntry[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; }
}

export function save(list: SurveyEntry[]): void {
  try { localStorage.setItem(KEY, JSON.stringify(list.slice(0, 200))); } catch { /* storage full or blocked */ }
}
