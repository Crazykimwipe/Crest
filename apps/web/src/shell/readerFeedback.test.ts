import { describe, expect, it } from "vitest";
import type { ReadEvent } from "@crest/engine";
import { describeSpeedChange, hasNewReaderEvent } from "./readerFeedback.js";

describe("describeSpeedChange", () => {
  it("describes an accepted speed change with its before and after values", () => {
    expect(describeSpeedChange("slower", 2.16, 1.9))
      .toBe("少しゆっくりにしました　2.16× → 1.90×");
    expect(describeSpeedChange("faster", 2.16, 2.42))
      .toBe("少し速くしました　2.16× → 2.42×");
  });

  it("explains a reached limit without claiming that the speed changed", () => {
    expect(describeSpeedChange("slower", 0.5, 0.5))
      .toBe("いちばんゆっくりの 0.50× です");
    expect(describeSpeedChange("faster", 3, 3))
      .toBe("いちばん速い 3.00× です");
  });
});

describe("hasNewReaderEvent", () => {
  const started: ReadEvent = { t: 0, type: "session_start", textId: "feedback", speed: 1 };
  const brake: ReadEvent = { t: 1, type: "brake", chunkIndex: 0, speed: 0.88 };
  const accelerate: ReadEvent = { t: 2, type: "accel_step", speed: 1.12 };

  it("detects both appended events and same-length replacements", () => {
    expect(hasNewReaderEvent(started, [started, brake])).toBe(true);
    expect(hasNewReaderEvent(brake, [started, accelerate])).toBe(true);
  });

  it("does not treat a rejected action as a new event", () => {
    expect(hasNewReaderEvent(brake, [started, brake])).toBe(false);
  });
});
