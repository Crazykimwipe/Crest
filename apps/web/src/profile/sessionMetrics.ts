import type { StorageLike } from "./storage.js";

export const SESSION_METRICS_STORAGE_KEY = "crest:last-session:v1";

export interface SessionMetrics {
  finalSpeed: number;
  chunksPerMinute: number;
}

type StoredSessionMetrics = Partial<Record<"ja" | "en", SessionMetrics>>;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSessionMetrics(value: unknown): value is SessionMetrics {
  if (!isObject(value)) return false;
  return typeof value.finalSpeed === "number" && Number.isFinite(value.finalSpeed) && value.finalSpeed > 0 &&
    typeof value.chunksPerMinute === "number" && Number.isFinite(value.chunksPerMinute) &&
    value.chunksPerMinute >= 0;
}

function parseStored(raw: string | null): StoredSessionMetrics {
  if (raw === null) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return isObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function readStored(storage: StorageLike): StoredSessionMetrics {
  try {
    return parseStored(storage.getItem(SESSION_METRICS_STORAGE_KEY));
  } catch {
    return {};
  }
}

export function loadPreviousSession(
  storage: StorageLike,
  lang: "ja" | "en",
): SessionMetrics | null {
  const value = readStored(storage)[lang];
  return isSessionMetrics(value) ? value : null;
}

export function savePreviousSession(
  storage: StorageLike,
  lang: "ja" | "en",
  metrics: SessionMetrics,
): void {
  if (!isSessionMetrics(metrics)) return;
  const stored = readStored(storage);
  try {
    storage.setItem(SESSION_METRICS_STORAGE_KEY, JSON.stringify({ ...stored, [lang]: metrics }));
  } catch {
    // Metrics are an enhancement; a storage quota must never block reading.
  }
}
