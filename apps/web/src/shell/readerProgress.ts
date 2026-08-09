interface TimedChunk {
  readonly plannedMs: number;
}

export interface ReaderProgressSummary {
  readonly percent: number;
  readonly remainingSeconds: number;
  readonly valueText: string;
}

export function summarizeReaderProgress(
  chunks: readonly TimedChunk[],
  index: number,
  speed: number,
  finished: boolean,
): ReaderProgressSummary {
  const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1;
  const boundedIndex = Math.min(Math.max(0, index), Math.max(0, chunks.length - 1));
  const percent = finished || chunks.length === 0
    ? 100
    : Math.min(99, Math.max(0, Math.round((boundedIndex / chunks.length) * 100)));
  let remainingPlannedMs = 0;
  if (!finished) {
    for (let chunkIndex = boundedIndex; chunkIndex < chunks.length; chunkIndex += 1) {
      remainingPlannedMs += chunks[chunkIndex]?.plannedMs ?? 0;
    }
  }
  const remainingSeconds = Math.max(0, Math.ceil(remainingPlannedMs / safeSpeed / 1_000));
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = String(remainingSeconds % 60).padStart(2, "0");

  return {
    percent,
    remainingSeconds,
    valueText: `進み具合 ${percent}パーセント、あと約${minutes}分${seconds}秒、いまの速さ${safeSpeed.toFixed(2)}倍`,
  };
}
