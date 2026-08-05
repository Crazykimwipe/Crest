import { describe, it, expect } from "vitest";
import { chunkKey, retention, FORGET_HALF_LIFE_MS } from "../src/model/profile.js";
import type { ChunkStat } from "../src/types.js";

describe("chunkKey", () => {
  it("normalizes case, digits and spacing", () => {
    expect(chunkKey("In Order  To 2026")).toBe("in order to #");
  });
});

describe("retention", () => {
  const base: ChunkStat = {
    key: "k", ewmaTime: 300, n: 6, lastBrakeAt: -1, lastSeenAt: 0, state: "automatized",
  };
  it("is 1 immediately after being seen", () => {
    expect(retention(base, 0)).toBe(1);
  });
  it("halves after one half-life", () => {
    expect(retention(base, FORGET_HALF_LIFE_MS)).toBeCloseTo(0.5, 6);
  });
});
