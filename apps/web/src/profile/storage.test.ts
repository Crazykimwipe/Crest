import { describe, expect, it } from "vitest";
import { countAutomatized, loadProfile, PROFILE_STORAGE_KEY, saveProfile } from "./storage.js";
import { createDefaultProfile } from "./defaultProfile.js";
import type { StorageLike } from "./storage.js";
import type { ChunkStat, UserProfile } from "@crest/engine";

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

function stat(key: string, state: ChunkStat["state"], lastSeenAt = 0): ChunkStat {
  return { key, ewmaTime: 300, n: 5, lastBrakeAt: -1, lastSeenAt, state };
}

describe("loadProfile", () => {
  it("returns the default profile when nothing is stored", () => {
    expect(loadProfile(memoryStorage(), "ja")).toEqual(createDefaultProfile("ja"));
  });

  it("falls back to the default profile on malformed JSON", () => {
    const storage = memoryStorage({ [PROFILE_STORAGE_KEY]: "{not json" });
    expect(loadProfile(storage, "en")).toEqual(createDefaultProfile("en"));
  });

  it("falls back when a weight is missing or not finite", () => {
    const broken = { ...createDefaultProfile("en"), weights: { lexical: Number.NaN } };
    const storage = memoryStorage({ [PROFILE_STORAGE_KEY]: JSON.stringify(broken) });
    expect(loadProfile(storage, "en")).toEqual(createDefaultProfile("en"));
  });

  it.each([0, -300])("falls back when baseSpeed is not positive: %s", (baseSpeed) => {
    const broken = { ...createDefaultProfile("en"), baseSpeed };
    const storage = memoryStorage({ [PROFILE_STORAGE_KEY]: JSON.stringify(broken) });
    expect(loadProfile(storage, "en")).toEqual(createDefaultProfile("en"));
  });

  it("round-trips a saved profile", () => {
    const storage = memoryStorage();
    const profile: UserProfile = {
      ...createDefaultProfile("ja"),
      baseSpeed: 372,
      stats: { "本を": stat("本を", "automatized", 10) },
    };
    saveProfile(storage, "ja", profile);

    expect(loadProfile(storage, "ja")).toEqual(profile);
  });

  it("keeps japanese and english learning in separate profiles", () => {
    const storage = memoryStorage();
    const japanese = { ...createDefaultProfile("ja"), baseSpeed: 390 };
    const english = { ...createDefaultProfile("en"), baseSpeed: 255 };

    saveProfile(storage, "ja", japanese);
    saveProfile(storage, "en", english);

    expect(loadProfile(storage, "ja")).toEqual(japanese);
    expect(loadProfile(storage, "en")).toEqual(english);
  });

  it("migrates only a legacy profile whose target matches the requested language", () => {
    const japanese = { ...createDefaultProfile("ja"), baseSpeed: 360 };
    const storage = memoryStorage({ [PROFILE_STORAGE_KEY]: JSON.stringify(japanese) });

    expect(loadProfile(storage, "ja")).toEqual(japanese);
    expect(loadProfile(storage, "en")).toEqual(createDefaultProfile("en"));
  });

  it("upgrades the old untouched japanese baseline during legacy migration", () => {
    const legacy = { ...createDefaultProfile("ja"), baseSpeed: 300 };
    const storage = memoryStorage({ [PROFILE_STORAGE_KEY]: JSON.stringify(legacy) });

    expect(loadProfile(storage, "ja").baseSpeed).toBe(480);
  });
});

describe("saveProfile", () => {
  it("keeps the most recently seen chunks when over the cap", () => {
    const storage = memoryStorage();
    const stats: Record<string, ChunkStat> = {};
    for (let index = 0; index < 5200; index += 1) {
      stats[`k${index}`] = stat(`k${index}`, "seen", index);
    }
    saveProfile(storage, "en", { ...createDefaultProfile("en"), stats });

    const restored = loadProfile(storage, "en");
    expect(Object.keys(restored.stats)).toHaveLength(5000);
    expect(restored.stats["k5199"]).toBeDefined();
    expect(restored.stats["k0"]).toBeUndefined();
  });

  it("does not throw when the storage rejects writes", () => {
    const failing: StorageLike = {
      getItem: () => null,
      setItem: () => {
        throw new Error("quota exceeded");
      },
    };
    expect(() => saveProfile(failing, "en", createDefaultProfile("en"))).not.toThrow();
  });
});

describe("countAutomatized", () => {
  it("counts only automatized chunks", () => {
    const profile: UserProfile = {
      ...createDefaultProfile("ja"),
      stats: {
        a: stat("a", "automatized"),
        b: stat("b", "stable"),
        c: stat("c", "automatized"),
      },
    };
    expect(countAutomatized(profile)).toBe(2);
  });
});
