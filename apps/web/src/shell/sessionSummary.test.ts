import { describe, expect, it } from "vitest";
import {
  formatDuration,
  formatPercentDifference,
  isCompletedSession,
  summarizeSession,
} from "./sessionSummary.js";
import type { ReadEvent } from "@crest/engine";

describe("summarizeSession", () => {
  it("returns zeroes for an empty log", () => {
    expect(summarizeSession([])).toEqual({
      elapsedMs: 0,
      chunksRead: 0,
      brakeCount: 0,
      finalSpeed: 1,
      chunksPerMinute: 0,
    });
  });

  it("counts shown chunks and brakes across the session", () => {
    const events: ReadEvent[] = [
      { t: 0, type: "session_start", textId: "t", speed: 1 },
      { t: 0, type: "chunk_shown", chunkIndex: 0, plannedMs: 500, speed: 1 },
      { t: 500, type: "chunk_shown", chunkIndex: 1, plannedMs: 500, speed: 1 },
      { t: 700, type: "brake", chunkIndex: 1, speed: 0.88 },
      { t: 60_000, type: "session_end", chunkIndex: 1 },
    ];

    const summary = summarizeSession(events);

    expect(summary.chunksRead).toBe(2);
    expect(summary.brakeCount).toBe(1);
    expect(summary.elapsedMs).toBe(60_000);
    expect(summary.chunksPerMinute).toBeCloseTo(2);
  });

  it("tracks the latest speed from acceleration steps", () => {
    const events: ReadEvent[] = [
      { t: 0, type: "chunk_shown", chunkIndex: 0, plannedMs: 100, speed: 1 },
      { t: 8000, type: "accel_step", speed: 1.02 },
    ];
    expect(summarizeSession(events).finalSpeed).toBeCloseTo(1.02);
  });

  it("distinguishes a completed session from an interrupted log", () => {
    expect(isCompletedSession([{ t: 0, type: "session_end", chunkIndex: 0 }])).toBe(true);
    expect(isCompletedSession([{ t: 0, type: "session_start", textId: "t", speed: 1 }])).toBe(false);
  });
});

describe("formatDuration", () => {
  it("formats minutes and zero-padded seconds", () => {
    expect(formatDuration(0)).toBe("0分00秒");
    expect(formatDuration(65_000)).toBe("1分05秒");
    expect(formatDuration(342_000)).toBe("5分42秒");
  });
});

describe("formatPercentDifference", () => {
  it("formats positive, negative, and unchanged values without evaluation language", () => {
    expect(formatPercentDifference(108, 100)).toBe("+8%");
    expect(formatPercentDifference(92, 100)).toBe("-8%");
    expect(formatPercentDifference(100.4, 100)).toBe("±0%");
  });

  it.each([0, Number.NaN, Number.POSITIVE_INFINITY])(
    "omits a comparison against an invalid previous value: %s",
    (previous) => expect(formatPercentDifference(100, previous)).toBeNull(),
  );
});
