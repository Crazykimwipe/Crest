import { describe, expect, it } from "vitest";
import { summarizeReaderProgress } from "./readerProgress.js";

const chunks = [
  { text: "one", plannedMs: 1_000 },
  { text: "two", plannedMs: 2_000 },
  { text: "three", plannedMs: 3_000 },
];

describe("summarizeReaderProgress", () => {
  it("reports coarse progress, speed-adjusted time, and a plain-language value", () => {
    expect(summarizeReaderProgress(chunks, 1, 2, false)).toEqual({
      percent: 33,
      remainingSeconds: 3,
      valueText: "進み具合 33パーセント、あと約0分03秒、いまの速さ2.00倍",
    });
  });

  it("reports a completed session as one hundred percent with no time remaining", () => {
    expect(summarizeReaderProgress(chunks, 2, 2, true)).toEqual({
      percent: 100,
      remainingSeconds: 0,
      valueText: "進み具合 100パーセント、あと約0分00秒、いまの速さ2.00倍",
    });
  });
});
