import type { ReadEvent } from "@crest/engine";
import { isCompletedSession } from "./sessionSummary.js";

export const COMPLETION_SETTLE_MS = 420;

export function scheduleCompletionTransition<T>(
  events: readonly ReadEvent[],
  schedule: (callback: () => void, delayMs: number) => T,
  leaveReader: () => void,
): T | null {
  if (!isCompletedSession(events)) return null;
  return schedule(leaveReader, COMPLETION_SETTLE_MS);
}
