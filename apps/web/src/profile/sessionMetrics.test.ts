import { describe, expect, it } from "vitest";
import type { StorageLike } from "./storage.js";
import {
  SESSION_METRICS_STORAGE_KEY,
  loadPreviousSession,
  savePreviousSession,
} from "./sessionMetrics.js";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe("previous session metrics", () => {
  it("returns null when missing, malformed, or invalid", () => {
    expect(loadPreviousSession(memoryStorage(), "ja")).toBeNull();
    expect(loadPreviousSession(memoryStorage({ [SESSION_METRICS_STORAGE_KEY]: "{" }), "ja")).toBeNull();
    const invalid = JSON.stringify({ ja: { finalSpeed: 0, chunksPerMinute: -1 } });
    expect(loadPreviousSession(memoryStorage({ [SESSION_METRICS_STORAGE_KEY]: invalid }), "ja")).toBeNull();
    expect(loadPreviousSession({
      getItem: () => {
        throw new Error("storage disabled");
      },
      setItem: () => undefined,
    }, "ja")).toBeNull();
  });

  it("round-trips metrics without overwriting the other language", () => {
    const storage = memoryStorage();
    savePreviousSession(storage, "ja", { finalSpeed: 1.2, chunksPerMinute: 72 });
    savePreviousSession(storage, "en", { finalSpeed: 1.4, chunksPerMinute: 54 });

    expect(loadPreviousSession(storage, "ja")).toEqual({ finalSpeed: 1.2, chunksPerMinute: 72 });
    expect(loadPreviousSession(storage, "en")).toEqual({ finalSpeed: 1.4, chunksPerMinute: 54 });
  });

  it("ignores invalid metrics and storage write failures", () => {
    const storage = memoryStorage();
    savePreviousSession(storage, "ja", { finalSpeed: Number.NaN, chunksPerMinute: 10 });
    expect(loadPreviousSession(storage, "ja")).toBeNull();

    const failing: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota exceeded");
      },
    };
    expect(() => savePreviousSession(failing, "en", { finalSpeed: 1, chunksPerMinute: 10 }))
      .not.toThrow();
  });
});
