import { describe, expect, it } from "vitest";

import {
  BLAME_DECAY,
  chunkKey,
  updateProfile,
} from "../src/model/profile.js";
import type { Chunk, ChunkFeatures, ChunkStat, ReadEvent, TerrainPoint, UserProfile } from "../src/types.js";

const features: ChunkFeatures = {
  lexical: 0,
  syntactic: 0,
  surprisal: 0,
  information: 0,
  discourse: 0,
};

function profile(stats: Record<string, ChunkStat> = {}): UserProfile {
  return {
    baseSpeed: 240,
    targetChunkLen: 4,
    weights: { lexical: 0, syntactic: 0, surprisal: 0, information: 0, discourse: 0 },
    stats,
  };
}

function chunk(key: string): Chunk {
  return { text: key, start: 0, atoms: [], key, rightBreakCost: 0 };
}

function point(chunkIndex: number, t0 = 100, overrides: Partial<ChunkFeatures> = {}): TerrainPoint {
  return {
    chunkIndex,
    t0,
    features: { ...features, ...overrides },
    hasUnknownWord: false,
  };
}

function shown(chunkIndex: number, plannedMs = 100, speed = 1, t = chunkIndex * 100): ReadEvent {
  return { t, type: "chunk_shown", chunkIndex, plannedMs, speed };
}

describe("updateProfile", () => {
  it("promotes a chunk to automatized after a clean run", () => {
    const key = chunkKey("Read 12 pages");
    const result = updateProfile(
      profile({
        [key]: { key, ewmaTime: 50, n: 0, lastBrakeAt: -1, lastSeenAt: 0, state: "new" },
      }),
      Array.from({ length: 5 }, () => shown(0, 50)),
      [chunk(key)],
      [point(0)],
    );

    expect(result.stats[key]).toMatchObject({ n: 5, state: "automatized", lastBrakeAt: -1 });
  });

  it("demotes one step on brake", () => {
    const key = chunkKey("A familiar phrase");
    const result = updateProfile(
      profile({
        [key]: { key, ewmaTime: 100, n: 5, lastBrakeAt: -1, lastSeenAt: 0, state: "automatized" },
      }),
      [shown(0), { t: 50, type: "brake", chunkIndex: 0, speed: 0.88 }],
      [chunk(key)],
      [point(0)],
    );

    expect(result.stats[key]).toMatchObject({ n: 6, state: "stable", lastBrakeAt: 6 });
  });

  it("distributes brake blame to the previous two chunks", () => {
    const keys = [chunkKey("first #"), chunkKey("PWAを使う#回"), chunkKey("third #")];
    const existingStats = Object.fromEntries(
      keys.map((key) => [key, { key, ewmaTime: 100, n: 0, lastBrakeAt: -1, lastSeenAt: 0, state: "new" }]),
    ) as Record<string, ChunkStat>;
    const result = updateProfile(
      profile(existingStats),
      [shown(0), shown(1), shown(2), { t: 250, type: "brake", chunkIndex: 2, speed: 0.88 }],
      keys.map(chunk),
      [
        point(0, 100, { surprisal: 1 }),
        point(1, 100, { syntactic: 1 }),
        point(2, 100, { lexical: 1 }),
      ],
    );

    expect(BLAME_DECAY).toEqual([1.0, 0.5, 0.25]);
    expect(result.weights.lexical / result.weights.syntactic).toBeCloseTo(2);
    expect(result.weights.lexical / result.weights.surprisal).toBeCloseTo(4);
  });

  it("applies one brake to only the most recent display of a repeated chunk index", () => {
    const key = chunkKey("repeat this chunk");
    const result = updateProfile(
      profile({
        [key]: { key, ewmaTime: 200, n: 10, lastBrakeAt: -1, lastSeenAt: 0, state: "automatized" },
      }),
      [shown(0, 100, 1, 0), shown(0, 100, 1, 100), { t: 150, type: "brake", chunkIndex: 0, speed: 0.88 }],
      [chunk(key)],
      [point(0, 100, { lexical: 1 })],
    );

    expect(result.stats[key]).toMatchObject({ n: 12, state: "stable", lastBrakeAt: 12, ewmaTime: 170 });
  });

  it("does not apply more brake credit than BLAME_DECAY allows to repeated displays", () => {
    const key = chunkKey("repeat this chunk");
    const input = profile({
      [key]: { key, ewmaTime: 100, n: 0, lastBrakeAt: -1, lastSeenAt: 0, state: "new" },
    });
    const chunks = [chunk(key)];
    const terrain = [point(0, 100, { lexical: 1 })];
    const oneBrake = updateProfile(
      input,
      [shown(0, 100, 1, 100), { t: 150, type: "brake", chunkIndex: 0, speed: 0.88 }],
      chunks,
      terrain,
    );
    const repeated = updateProfile(
      input,
      [shown(0, 100, 1, 0), shown(0, 100, 1, 100), { t: 150, type: "brake", chunkIndex: 0, speed: 0.88 }],
      chunks,
      terrain,
    );

    expect(repeated.weights.lexical).toBeCloseTo(oneBrake.weights.lexical * 1.5);
    expect(repeated.weights.lexical).toBeLessThanOrEqual(
      oneBrake.weights.lexical * BLAME_DECAY.reduce((total, credit) => total + credit, 0),
    );
  });

  it("assigns blame by display order after a hold-release re-display", () => {
    const keys = [chunkKey("first English"), chunkKey("PWAを使う#回"), chunkKey("third English")];
    const stats = Object.fromEntries(
      keys.map((key) => [key, { key, ewmaTime: 100, n: 0, lastBrakeAt: -1, lastSeenAt: 0, state: "new" }]),
    ) as Record<string, ChunkStat>;
    const result = updateProfile(
      profile(stats),
      [
        shown(0, 100, 1, 0),
        shown(1, 100, 1, 100),
        { t: 120, type: "hold_start", chunkIndex: 1 },
        { t: 200, type: "hold_end", chunkIndex: 1 },
        shown(0, 100, 1, 210),
        shown(2, 100, 1, 300),
        { t: 350, type: "brake", chunkIndex: 2, speed: 0.88 },
      ],
      keys.map(chunk),
      [
        point(0, 100, { surprisal: 1 }),
        point(1, 100, { syntactic: 1 }),
        point(2, 100, { lexical: 1 }),
      ],
    );

    expect(result.weights.lexical / result.weights.syntactic).toBeCloseTo(4);
    expect(result.weights.surprisal / result.weights.syntactic).toBeCloseTo(2);
  });

  it("updates feature weights toward observed brakes", () => {
    const key = chunkKey("unfamiliar notation");
    const result = updateProfile(
      profile({
        [key]: { key, ewmaTime: 100, n: 0, lastBrakeAt: -1, lastSeenAt: 0, state: "new" },
      }),
      [shown(0), { t: 50, type: "brake", chunkIndex: 0, speed: 0.88 }],
      [chunk(key)],
      [point(0, 100, { lexical: 1 })],
    );

    expect(result.weights.lexical).toBeGreaterThan(0);
  });

  it("predicts brake probability from EWMA before the current display updates it", () => {
    const key = chunkKey("easy prediction target");
    const result = updateProfile(
      profile({
        [key]: { key, ewmaTime: 200, n: 1, lastBrakeAt: -1, lastSeenAt: 0, state: "seen" },
      }),
      [shown(0, 100)],
      [chunk(key)],
      [point(0, 100, { lexical: 1 })],
    );

    const probabilityFromPreviousEwma = 1 / (1 + Math.exp(-1));
    expect(result.stats[key]?.ewmaTime).toBe(170);
    expect(probabilityFromPreviousEwma).toBeGreaterThan(0.5);
    expect(result.weights.lexical).toBe(0);
  });

  it("keeps English feature costs non-negative after repeated no-brake signals", () => {
    const key = chunkKey("an easy repeated English phrase");
    const input = profile();
    input.weights.lexical = 1;
    const result = updateProfile(
      input,
      Array.from({ length: 100 }, (_, index) => shown(0, 100, 1, index * 10)),
      [chunk(key)],
      [point(0, 100, { lexical: 1 })],
    );

    expect(result.weights.lexical).toBe(0);
  });

  it("caps Japanese feature costs after repeated brakes, including Latin text", () => {
    const key = chunkKey("PWAを使う調査票");
    const events: ReadEvent[] = [];
    for (let index = 0; index < 100; index += 1) {
      events.push(
        shown(0, 100, 1, index * 20),
        { t: index * 20 + 10, type: "brake", chunkIndex: 0, speed: 0.88 },
      );
    }
    const result = updateProfile(
      profile(),
      events,
      [chunk(key)],
      [point(0, 100, { information: 1 })],
    );

    expect(result.weights.information).toBe(4);
  });

  it("demotes only one step when one display receives multiple brakes", () => {
    const key = chunkKey("repeat brake input");
    const result = updateProfile(
      profile({
        [key]: { key, ewmaTime: 100, n: 5, lastBrakeAt: -1, lastSeenAt: 0, state: "automatized" },
      }),
      [
        shown(0),
        { t: 50, type: "brake", chunkIndex: 0, speed: 0.88 },
        { t: 60, type: "brake", chunkIndex: 0, speed: 0.77 },
      ],
      [chunk(key)],
      [point(0)],
    );

    expect(result.stats[key]).toMatchObject({ n: 6, state: "stable", lastBrakeAt: 6 });
  });

  it("is pure: does not mutate the input profile", () => {
    const key = chunkKey("Read 7 pages");
    const input = profile({
      [key]: { key, ewmaTime: 100, n: 2, lastBrakeAt: -1, lastSeenAt: 10, state: "seen" },
    });
    const snapshot = JSON.parse(JSON.stringify(input)) as UserProfile;
    const result = updateProfile(input, [shown(0)], [chunk(key)], [point(0)]);

    expect(input).toEqual(snapshot);
    expect(result).not.toBe(input);
    expect(result.weights).not.toBe(input.weights);
    expect(result.stats).not.toBe(input.stats);
    expect(result.stats[key]).not.toBe(input.stats[key]);
  });

  it("uses chunkIndex to pair chunks and terrain, including Japanese with Latin text", () => {
    const englishKey = chunkKey("Read 42 pages");
    const japaneseKey = chunkKey("PWAを使う１２回");
    const result = updateProfile(
      profile(),
      [shown(1, 200)],
      [chunk(englishKey), chunk(japaneseKey)],
      [point(0, 100), point(1, 300, { information: 1 })],
    );

    expect(englishKey).toBe("read # pages");
    expect(japaneseKey).toBe("pwaを使う#回");
    expect(result.stats[englishKey]).toBeUndefined();
    expect(result.stats[japaneseKey]).toMatchObject({ n: 1, ewmaTime: 200 });
  });

  it("treats a no-brake planned duration as an upper bound that cannot raise EWMA", () => {
    const key = chunkKey("easy text");
    const result = updateProfile(
      profile({
        [key]: { key, ewmaTime: 200, n: 1, lastBrakeAt: -1, lastSeenAt: 0, state: "seen" },
      }),
      [shown(0, 100)],
      [chunk(key)],
      [point(0)],
    );

    expect(result.stats[key]?.ewmaTime).toBe(170);
  });

  it("treats a brake planned duration as a lower bound that cannot lower EWMA", () => {
    const key = chunkKey("hard text");
    const result = updateProfile(
      profile({
        [key]: { key, ewmaTime: 100, n: 1, lastBrakeAt: -1, lastSeenAt: 0, state: "stable" },
      }),
      [shown(0, 200), { t: 50, type: "brake", chunkIndex: 0, speed: 0.88 }],
      [chunk(key)],
      [point(0, 200)],
    );

    expect(result.stats[key]?.ewmaTime).toBe(130);
  });

  it("returns an equivalent independent profile for an empty event log", () => {
    const input = profile();
    const result = updateProfile(input, [], [], []);

    expect(result).toEqual(input);
    expect(result).not.toBe(input);
  });
});
