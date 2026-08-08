import { describe, expect, it } from "vitest";
import { FREQUENCY_STORAGE_KEY, loadFrequency, saveFrequency } from "./storage.js";
import type { StorageLike } from "./storage.js";

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = { ...initial };
  return {
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
  };
}

describe("frequency storage", () => {
  it("returns undefined when nothing is stored", () => {
    expect(loadFrequency(memoryStorage())).toBeUndefined();
  });

  it("returns undefined for malformed content instead of throwing", () => {
    expect(loadFrequency(memoryStorage({ [FREQUENCY_STORAGE_KEY]: "{oops" }))).toBeUndefined();
  });

  it("round-trips a valid export", () => {
    const storage = memoryStorage();
    saveFrequency(storage, { version: 1, counts: { pwa: 3 }, totalTokens: 3 });
    expect(loadFrequency(storage)).toEqual({ version: 1, counts: { pwa: 3 }, totalTokens: 3 });
  });

  it("does not throw when the storage rejects writes", () => {
    const failing: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota exceeded");
      },
    };
    expect(() => saveFrequency(failing, { version: 1, counts: {}, totalTokens: 0 })).not.toThrow();
  });
});
