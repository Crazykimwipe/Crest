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
});
