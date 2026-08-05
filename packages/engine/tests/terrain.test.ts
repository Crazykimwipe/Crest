import { describe, expect, it } from "vitest";
import { buildTerrain, T_MIN, T_PER_UNIT } from "../src/terrain/terrain.js";
import type { FrequencyTable } from "../src/terrain/terrain.js";
import type { Atom, Chunk, ChunkStat, UserProfile } from "../src/types.js";

function profile(stats: Record<string, ChunkStat> = {}): UserProfile {
  return {
    baseSpeed: 300,
    targetChunkLen: 3,
    weights: {
      lexical: 1,
      syntactic: 1,
      surprisal: 1,
      information: 1,
      discourse: 1,
    },
    stats,
  };
}

function atom(text: string, kind: Atom["kind"] = "content"): Atom {
  return { text, start: 0, breakCost: 9, kind };
}

function chunk(
  text: string,
  atoms: readonly Atom[],
  rightBreakCost = 9,
): Chunk {
  return { text, start: 0, atoms, key: text.toLowerCase(), rightBreakCost };
}

function frequency(entries: Record<string, number>): FrequencyTable {
  return {
    size: Object.keys(entries).length,
    zipf(word: string): number | undefined {
      return entries[word.toLowerCase()];
    },
  };
}

function automatized(key: string): ChunkStat {
  return {
    key,
    ewmaTime: T_MIN,
    n: 8,
    lastBrakeAt: -1,
    lastSeenAt: 0,
    state: "automatized",
  };
}

function neutralProfile(): UserProfile {
  return {
    ...profile(),
    weights: {
      lexical: 0,
      syntactic: 0,
      surprisal: 0,
      information: 0,
      discourse: 0,
    },
  };
}

describe("buildTerrain", () => {
  const freq = frequency({ common: 6, rare: 1, we: 6, read: 6, specialist: 2 });

  it("gives higher t0 to chunks containing rare words", () => {
    const common = chunk("common", [atom("common")]);
    const rare = chunk("rare", [atom("rare")]);
    const terrain = buildTerrain([common, rare], "en", profile(), freq);

    expect(terrain[1]?.features.lexical).toBeGreaterThan(terrain[0]?.features.lexical ?? 1);
    expect(terrain[1]?.t0).toBeGreaterThan(terrain[0]?.t0 ?? Infinity);
  });

  it("adds cost at clause boundaries", () => {
    const middle = chunk("we read", [atom("we"), atom("read")]);
    const boundary = chunk("we read.", [atom("we"), atom("read"), atom(".", "punct")], 0);
    const terrain = buildTerrain([middle, boundary], "en", profile(), freq);

    expect(terrain[1]?.features.syntactic).toBeGreaterThan(terrain[0]?.features.syntactic ?? 1);
  });

  it("adds cost for negation and numerals", () => {
    const plain = chunk("we read", [atom("we"), atom("read")]);
    const marked = chunk("not 42 ms", [atom("not"), atom("42"), atom("ms")]);
    const terrain = buildTerrain([plain, marked], "en", profile(), freq);

    expect(terrain[0]?.features.information).toBe(0);
    expect(terrain[1]?.features.information).toBeGreaterThan(0);
  });

  it("discounts automatized chunks but never below T_MIN", () => {
    const familiar = chunk("common", [atom("common")]);
    const terrain = buildTerrain([familiar], "en", profile({ common: automatized("common") }), freq);
    const baseline = buildTerrain([familiar], "en", profile(), freq);

    expect(terrain[0]?.t0).toBe(T_MIN);
    expect(terrain[0]?.t0).toBeLessThan(baseline[0]?.t0 ?? T_MIN);
    expect(terrain[0]?.t0).toBeGreaterThanOrEqual(T_MIN);
  });

  it("flags unknown words", () => {
    const terrain = buildTerrain([chunk("neologism", [atom("neologism")])], "en", profile(), freq);

    expect(terrain[0]?.hasUnknownWord).toBe(true);
    expect(terrain[0]?.features.lexical).toBe(1);
    expect(terrain[0]?.features.discourse).toBeGreaterThan(0);
  });

  it("returns no terrain points for an empty chunk list", () => {
    expect(buildTerrain([], "en", profile(), freq)).toEqual([]);
  });

  it("keeps every feature normalized for punctuation-only chunks", () => {
    const terrain = buildTerrain([chunk("…", [atom("…", "punct")], 0)], "en", profile(), freq);
    const point = terrain[0];

    expect(point?.hasUnknownWord).toBe(false);
    expect(point?.t0).toBeGreaterThanOrEqual(T_MIN);
    for (const value of Object.values(point?.features ?? {})) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });

  it("marks a low-frequency term only on its first appearance in the chunk sequence", () => {
    const specialist = chunk("specialist", [atom("specialist")]);
    const terrain = buildTerrain([specialist, specialist], "en", profile(), freq);

    expect(terrain[0]?.features.discourse).toBeGreaterThan(terrain[1]?.features.discourse ?? 1);
  });

  it("counts Japanese chunks by characters even when they include Latin letters", () => {
    const mixed = chunk("PWAを使う", [atom("PWA"), atom("を", "function"), atom("使う")]);
    const japanese = buildTerrain(
      [mixed],
      "ja",
      neutralProfile(),
      frequency({ pwa: 6, "使う": 6 }),
    );
    const english = buildTerrain(
      [chunk("PWA use", [atom("PWA"), atom("use")])],
      "en",
      neutralProfile(),
      frequency({ pwa: 6, use: 6 }),
    );

    expect(japanese[0]?.t0).toBe(T_MIN + T_PER_UNIT * 6);
    expect(english[0]?.t0).toBe(T_MIN + T_PER_UNIT * 2);
  });

  it("does not mistake まず or はず for Japanese negation", () => {
    const terrain = buildTerrain(
      [chunk("まず", [atom("まず")]), chunk("はず", [atom("はず")])],
      "ja",
      profile(),
      frequency({ "まず": 6, "はず": 6 }),
    );

    expect(terrain.map((point) => point.features.information)).toEqual([0, 0]);
  });

  it("does not mark ordinary two-kanji words as first-use specialist terms", () => {
    const ordinaryFrequency = frequency({ "会社": 6, "問題": 6 });
    const company = buildTerrain([chunk("会社", [atom("会社")])], "ja", profile(), ordinaryFrequency);
    const problem = buildTerrain([chunk("問題", [atom("問題")])], "ja", profile(), ordinaryFrequency);

    expect(company[0]?.features.discourse).toBe(0);
    expect(problem[0]?.features.discourse).toBe(0);
  });
});
