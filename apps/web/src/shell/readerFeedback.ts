import type { ReadEvent } from "@crest/engine";

export type SpeedChangeDirection = "slower" | "faster";

export function hasNewReaderEvent(
  previousLastEvent: ReadEvent | undefined,
  events: readonly ReadEvent[],
): boolean {
  return events[events.length - 1] !== previousLastEvent;
}

export function describeSpeedChange(
  direction: SpeedChangeDirection,
  before: number,
  after: number,
): string {
  if (Math.abs(after - before) < 0.005) {
    return direction === "slower"
      ? `いちばんゆっくりの ${after.toFixed(2)}× です`
      : `いちばん速い ${after.toFixed(2)}× です`;
  }

  const action = direction === "slower" ? "少しゆっくりにしました" : "少し速くしました";
  return `${action}　${before.toFixed(2)}× → ${after.toFixed(2)}×`;
}
