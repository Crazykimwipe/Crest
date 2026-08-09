import type { ReadEvent } from "@crest/engine";

export interface SessionSummary {
  /** 読了までの実時間 (ms) */
  elapsedMs: number;
  /** 表示したチャンク数 */
  chunksRead: number;
  /** ブレーキ回数 */
  brakeCount: number;
  /** 最後の巡航倍率 */
  finalSpeed: number;
  /** 実効チャンク毎分 */
  chunksPerMinute: number;
}

export function summarizeSession(events: readonly ReadEvent[]): SessionSummary {
  let start: number | null = null;
  let end: number | null = null;
  let chunksRead = 0;
  let brakeCount = 0;
  let finalSpeed = 1;

  for (const event of events) {
    if (start === null) start = event.t;
    end = event.t;

    if (event.type === "chunk_shown") {
      chunksRead += 1;
      finalSpeed = event.speed;
    } else if (event.type === "brake") {
      brakeCount += 1;
      finalSpeed = event.speed;
    } else if (event.type === "accel_step") {
      finalSpeed = event.speed;
    }
  }

  const elapsedMs = start === null || end === null ? 0 : Math.max(0, end - start);
  const minutes = elapsedMs / 60_000;

  return {
    elapsedMs,
    chunksRead,
    brakeCount,
    finalSpeed,
    chunksPerMinute: minutes > 0 ? chunksRead / minutes : 0,
  };
}

export function isCompletedSession(events: readonly ReadEvent[]): boolean {
  return events.some((event) => event.type === "session_end");
}

export function formatPercentDifference(current: number, previous: number): string | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null;
  const rounded = Math.round(((current - previous) / previous) * 100);
  if (rounded === 0) return "±0%";
  return rounded > 0 ? `+${rounded}%` : `${rounded}%`;
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}分${String(seconds).padStart(2, "0")}秒`;
}
