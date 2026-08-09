import { describe, expect, it } from "vitest";
import { createDefaultProfile } from "./defaultProfile.js";

describe("createDefaultProfile", () => {
  it("gives japanese a character-scale target length", () => {
    const profile = createDefaultProfile("ja");
    expect(profile.targetChunkLen).toBeGreaterThanOrEqual(8);
    expect(profile.targetChunkLen).toBeLessThanOrEqual(14);
    expect(profile.baseSpeed).toBe(480);
  });

  it("gives english a word-scale target length", () => {
    const profile = createDefaultProfile("en");
    expect(profile.targetChunkLen).toBeGreaterThanOrEqual(3);
    expect(profile.targetChunkLen).toBeLessThanOrEqual(5);
    expect(profile.baseSpeed).toBe(300);
  });

  it("starts with neutral, finite weights and no stats", () => {
    const profile = createDefaultProfile("en");
    for (const value of Object.values(profile.weights)) {
      expect(Number.isFinite(value)).toBe(true);
    }
    expect(profile.stats).toEqual({});
  });

  it("returns an independent object on each call", () => {
    const a = createDefaultProfile("ja");
    const b = createDefaultProfile("ja");
    a.weights.lexical = 99;
    expect(b.weights.lexical).toBe(1);
  });
});
