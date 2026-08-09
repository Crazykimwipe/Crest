import { describe, expect, it, vi } from "vitest";
import type { ReadEvent } from "@crest/engine";
import {
  COMPLETION_SETTLE_MS,
  scheduleCompletionTransition,
} from "./completionTransition.js";

describe("scheduleCompletionTransition", () => {
  it("leaves the reader after one beat when the session completed naturally", () => {
    const leaveReader = vi.fn();
    const schedule = vi.fn((callback: () => void, delayMs: number) => {
      expect(delayMs).toBe(COMPLETION_SETTLE_MS);
      callback();
      return 1;
    });
    const events: readonly ReadEvent[] = [
      { t: 0, type: "session_start", textId: "complete", speed: 1 },
      { t: 100, type: "session_end", chunkIndex: 0 },
    ];

    scheduleCompletionTransition(events, schedule, leaveReader);

    expect(schedule).toHaveBeenCalledOnce();
    expect(leaveReader).toHaveBeenCalledOnce();
  });

  it("does not schedule a second transition for an interrupted session", () => {
    const leaveReader = vi.fn();
    const schedule = vi.fn(() => 1);
    const events: readonly ReadEvent[] = [
      { t: 0, type: "session_start", textId: "interrupted", speed: 1 },
      { t: 20, type: "chunk_shown", chunkIndex: 0, plannedMs: 300, speed: 1 },
    ];

    scheduleCompletionTransition(events, schedule, leaveReader);

    expect(schedule).not.toHaveBeenCalled();
    expect(leaveReader).not.toHaveBeenCalled();
  });
});
