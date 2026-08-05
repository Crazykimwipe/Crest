import { describe, expect, it } from "vitest";
import { segment } from "../src/segmenter/segment.js";
import { BREAK_COST } from "../src/segmenter/cost.js";
import type { ChunkStat, UserProfile } from "../src/types.js";

function profile(
  targetChunkLen: number,
  stats: Record<string, ChunkStat> = {},
): UserProfile {
  return {
    baseSpeed: 300,
    targetChunkLen,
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

function automatizedStat(key: string): ChunkStat {
  return {
    key,
    ewmaTime: 200,
    n: 8,
    lastBrakeAt: -1,
    lastSeenAt: 0,
    state: "automatized",
  };
}

describe("segment", () => {
  it("prefers breaking at clause markers over inside noun phrases", () => {
    const chunks = segment(
      "alpha beta because gamma delta",
      "en",
      profile(3),
    );

    expect(chunks.map((chunk) => chunk.text)).toEqual([
      "alpha beta",
      "because gamma delta",
    ]);
    expect(chunks[0]?.rightBreakCost).toBe(BREAK_COST.conjunction);
  });

  it("keeps formulaic sequences intact (in order to)", () => {
    const chunks = segment(
      "we work in order to learn",
      "en",
      profile(3),
    );

    expect(chunks.map((chunk) => chunk.text)).toEqual([
      "we work",
      "in order to learn",
    ]);
    expect(
      chunks.some((chunk) => chunk.text.includes("in order to")),
    ).toBe(true);
  });

  it("respects profile.targetChunkLen", () => {
    const text = "one two, three four, five six.";
    const shortTarget = segment(text, "en", profile(2));
    const longTarget = segment(text, "en", profile(4));

    expect(shortTarget.map((chunk) => chunk.text)).toEqual([
      "one two,",
      "three four,",
      "five six.",
    ]);
    expect(longTarget).toHaveLength(1);
    expect(longTarget[0]?.text).toBe(text);
  });

  it("never breaks where breakCost is Infinity", () => {
    const chunks = segment("the model, works.", "en", profile(1));

    expect(chunks[0]?.atoms.map((atom) => atom.text)).toEqual([
      "the",
      "model",
      ",",
    ]);
    expect(chunks.every((chunk) => chunk.rightBreakCost !== Infinity)).toBe(true);
  });

  it("merges adjacent automatized chunks", () => {
    const text = "alpha beta, gamma delta.";
    const initial = segment(text, "en", profile(2));
    const stats = Object.fromEntries(
      initial.map((chunk) => [chunk.key, automatizedStat(chunk.key)]),
    );

    expect(initial.map((chunk) => chunk.text)).toEqual([
      "alpha beta,",
      "gamma delta.",
    ]);

    const merged = segment(text, "en", profile(2, stats));

    expect(merged).toHaveLength(1);
    expect(merged[0]?.text).toBe(text);
    expect(merged[0]?.atoms).toHaveLength(
      initial.reduce((sum, chunk) => sum + chunk.atoms.length, 0),
    );
  });

  it("returns no chunks for empty or whitespace-only text", () => {
    expect(segment("", "en", profile(3))).toEqual([]);
    expect(segment(" \t\n", "ja", profile(10))).toEqual([]);
  });

  it("returns one chunk for a single atom", () => {
    const chunks = segment("hello", "en", profile(3));

    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toMatchObject({
      text: "hello",
      start: 0,
      key: "hello",
      rightBreakCost: BREAK_COST.sentence,
    });
    expect(chunks[0]?.atoms).toHaveLength(1);
  });

  it("keeps one chunk when every internal boundary is Infinity", () => {
    const chunks = segment("in the model", "en", profile(1));

    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.atoms.map((atom) => atom.breakCost)).toEqual([
      Infinity,
      Infinity,
      BREAK_COST.sentence,
    ]);
  });

  it("never separates a japanese particle from the preceding atom", () => {
    const chunks = segment("本を読む", "ja", profile(1));

    expect(chunks.map((chunk) => chunk.text)).toEqual(["本を", "読む"]);
    expect(chunks[0]?.atoms.map((atom) => atom.text)).toEqual(["本", "を"]);
    expect(chunks[0]?.atoms[0]?.breakCost).toBe(Infinity);
  });

  it("keeps a japanese formulaic sequence intact (だけでなく)", () => {
    const chunks = segment("だけでなく", "ja", profile(2));

    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.text).toBe("だけでなく");
    expect(chunks[0]?.atoms.map((atom) => atom.text)).toEqual([
      "だけ",
      "で",
      "なく",
    ]);
  });

  it("measures japanese targets in characters and english targets in words", () => {
    const japanese = segment("東京大阪、京都神戸。", "ja", profile(4));
    const english = segment("tokyo osaka, kyoto kobe.", "en", profile(4));

    expect(japanese.map((chunk) => chunk.text)).toEqual([
      "東京大阪、",
      "京都神戸。",
    ]);
    expect(japanese.map((chunk) => Array.from(chunk.text).length)).toEqual([5, 5]);
    expect(english).toHaveLength(1);
    expect(english[0]?.atoms.filter((atom) => atom.kind !== "punct")).toHaveLength(4);
  });
});
