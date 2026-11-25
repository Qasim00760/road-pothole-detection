import { describe, expect, it } from "vitest";
import { mapsLink, shouldLog, summarise, toCsv, type SurveyEntry } from "../src/survey";
import { sizeOf } from "../src/detector/geometry";
import type { Detection } from "../src/detector/types";

const d = (w: number, h: number): Detection => ({ x: 0, y: 0, w, h, score: 0.9, cls: "pothole" });

describe("pothole size", () => {
  it("grades by share of the frame", () => {
    expect(sizeOf(d(10, 10), 1000, 1000)).toBe("small");   // 0.01%
    expect(sizeOf(d(200, 150), 1000, 1000)).toBe("medium"); // 3%
    expect(sizeOf(d(400, 300), 1000, 1000)).toBe("large");  // 12%
  });
  it("counts each size", () => {
    expect(summarise([d(10, 10), d(10, 10), d(400, 300)], 1000, 1000)).toEqual({ potholes: 3, sizes: { small: 2, medium: 0, large: 1 } });
  });
});

describe("shouldLog", () => {
  it("never logs an empty frame", () => expect(shouldLog(null, 0, 0)).toBe(false));
  it("logs the first pothole", () => expect(shouldLog(null, 0, 1)).toBe(true));
  it("skips the same pothole seen again a moment later", () => expect(shouldLog({ time: 0, potholes: 1 }, 1000, 1)).toBe(false));
  it("logs again after the gap", () => expect(shouldLog({ time: 0, potholes: 1 }, 3500, 1)).toBe(true));
  it("logs early when more potholes appear", () => expect(shouldLog({ time: 0, potholes: 1 }, 500, 2)).toBe(true));
});

describe("export", () => {
  const e: SurveyEntry = { id: "1", time: "2026-11-25T10:00:00.000Z", potholes: 2, sizes: { small: 1, medium: 1, large: 0 }, lat: 33.6844, lon: 73.0479, accuracy: 8.4, thumb: "" };
  it("links to the map location", () => expect(mapsLink(e)).toBe("https://www.google.com/maps?q=33.684400,73.047900"));
  it("has no link without GPS", () => expect(mapsLink({ ...e, lat: null, lon: null })).toBeNull());
  it("writes a CSV row per entry", () => {
    const rows = toCsv([e]).split("\n");
    expect(rows).toHaveLength(2);
    expect(rows[1]).toBe('"2026-11-25T10:00:00.000Z","2","1","1","0","33.684400","73.047900","8"');
  });
});
