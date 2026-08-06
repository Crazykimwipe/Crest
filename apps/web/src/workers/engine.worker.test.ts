import { describe, expect, it } from "vitest";
import { segment } from "@crest/engine";
import type { UserProfile } from "@crest/engine";

const profile: UserProfile = {
  baseSpeed: 300,
  targetChunkLen: 4,
  weights: {
    lexical: 0,
    syntactic: 0,
    surprisal: 0,
    information: 0,
    discourse: 0,
  },
  stats: {},
};

describe("@crest/engine public segment API", () => {
  it("segments English text", () => {
    const chunks = segment("Read the model quickly.", "en", profile);

    expect(chunks).not.toHaveLength(0);
    expect(chunks.map((chunk) => chunk.text).join("")).toBe("Read the model quickly.");
  });

  it("segments Japanese text with Latin characters", () => {
    const chunks = segment("PWAを使う。", "ja", profile);

    expect(chunks).not.toHaveLength(0);
    expect(chunks.map((chunk) => chunk.text).join("")).toBe("PWAを使う。");
  });
});
