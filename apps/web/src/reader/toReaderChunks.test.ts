import { describe, expect, it } from "vitest";
import { prepareReaderChunks, toReaderChunks } from "./toReaderChunks.js";
import { createDefaultProfile } from "../profile/defaultProfile.js";
import { createLanguageFrequencyTable } from "../frequency/table.js";
import type { Chunk, FrequencyTable, TerrainPoint } from "@crest/engine";

const noopFreq: FrequencyTable = { zipf: () => undefined };

function chunk(text: string, rightBreakCost: number): Chunk {
  return { text, start: 0, atoms: [], key: text.toLowerCase(), rightBreakCost };
}

function point(chunkIndex: number, t0: number): TerrainPoint {
  return {
    chunkIndex,
    t0,
    features: { lexical: 0, syntactic: 0, surprisal: 0, information: 0, discourse: 0 },
    hasUnknownWord: false,
  };
}

describe("toReaderChunks", () => {
  it("always marks the first chunk as a clause start", () => {
    const chunks = [chunk("alpha", 9)];
    const terrain = [point(0, 500)];

    const result = toReaderChunks(chunks, terrain);

    expect(result).toEqual([{ text: "alpha", plannedMs: 500, startsClause: true }]);
  });

  it("marks a clause start after a sentence-level boundary", () => {
    const chunks = [chunk("alpha.", 0), chunk("beta", 9)];
    const terrain = [point(0, 300), point(1, 400)];

    const result = toReaderChunks(chunks, terrain);

    expect(result[1]).toEqual({ text: "beta", plannedMs: 400, startsClause: true });
  });

  it("does not mark a clause start inside a phrase", () => {
    const chunks = [chunk("alpha", 9), chunk("beta", 9)];
    const terrain = [point(0, 300), point(1, 400)];

    const result = toReaderChunks(chunks, terrain);

    expect(result[1]).toEqual({ text: "beta", plannedMs: 400 });
    expect(result[1]).not.toHaveProperty("startsClause");
  });

  it("throws when chunks and terrain lengths disagree", () => {
    expect(() => toReaderChunks([chunk("a", 0)], [])).toThrow(RangeError);
  });
});

describe("prepareReaderChunks", () => {
  it("produces reader chunks from english text with positive plannedMs", () => {
    const source = "We read quickly, and it works.";
    const result = prepareReaderChunks(source, "en", createDefaultProfile("en"), noopFreq);

    expect(result.length).toBeGreaterThan(0);
    // チャンク境界の空白は atom に属さないため失われる(design-spec §2.2)。
    // 空白を除いた文字内容が保たれていることだけを見る。
    const rebuilt = result.map((c) => c.text).join("").replace(/\s+/gu, "");
    expect(rebuilt).toBe(source.replace(/\s+/gu, ""));
    for (const c of result) {
      expect(c.plannedMs).toBeGreaterThan(0);
    }
  });

  it("produces reader chunks from japanese text with Latin words", () => {
    const result = prepareReaderChunks(
      "PWAを使うときも速すぎたら押すだけ。",
      "ja",
      createDefaultProfile("ja"),
      createLanguageFrequencyTable("ja"),
    );

    expect(result.length).toBeGreaterThan(0);
    expect(result.map((c) => c.text).join("")).toBe("PWAを使うときも速すぎたら押すだけ。");
    for (const c of result) {
      expect(c.plannedMs).toBeGreaterThan(0);
    }
  });

  it("returns no chunks for empty text", () => {
    expect(prepareReaderChunks("", "en", createDefaultProfile("en"), noopFreq)).toEqual([]);
  });
});
