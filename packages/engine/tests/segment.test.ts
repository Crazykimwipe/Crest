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

  it("does not split japanese dependent endings from their stems", () => {
    const chunks = segment(
      "難所では急がずに立ち止まり、自分らしいリズムで確かめながら読む。",
      "ja",
      profile(6),
    );

    expect(chunks.some((chunk) => chunk.text.includes("急がずに"))).toBe(true);
    expect(chunks.some((chunk) => chunk.text.includes("自分らしい"))).toBe(true);
    expect(chunks.some((chunk) => chunk.text.includes("確かめながら"))).toBe(true);
    expect(chunks.some((chunk) => chunk.text.endsWith("急が"))).toBe(false);
    expect(chunks.some((chunk) => chunk.text.endsWith("自分"))).toBe(false);
  });

  it("does not strand a japanese content prefix at the end of a chunk", () => {
    const chunks = segment(
      "よく知っている言葉は自然にひとまとまりになり、視線は少しずつ先へ進む。",
      "ja",
      profile(10),
    );

    expect(chunks.some((chunk) => chunk.text.includes("ひとまとまり"))).toBe(true);
    expect(chunks.some((chunk) => chunk.text.endsWith("ひと"))).toBe(false);
  });

  it("does not strand japanese attributives at the end of a chunk", () => {
    const chunks = segment(
      "朝の電車で短い記事を開くと、難しい説明や新しい名前が現れた静かな場所へ進む。",
      "ja",
      profile(10),
    );

    for (const phrase of ["短い記事", "新しい名前", "静かな場所"]) {
      expect(chunks.some((chunk) => chunk.text.includes(phrase))).toBe(true);
    }
    expect(chunks.some((chunk) => /(?:短い|新しい|静かな)$/u.test(chunk.text))).toBe(false);
  });

  it("keeps japanese content prefixes intact in Latin-mixed text", () => {
    const chunks = segment(
      "PWAを使うと、文章はひとまとまりになる。",
      "ja",
      profile(6),
    );

    expect(chunks.map((chunk) => chunk.text).join("")).toBe("PWAを使うと、文章はひとまとまりになる。");
    expect(chunks.some((chunk) => chunk.text.includes("ひとまとまり"))).toBe(true);
    expect(chunks.some((chunk) => chunk.text.endsWith("ひと"))).toBe(false);
  });

  it("keeps ICU-split japanese compound nouns intact in Latin-mixed text", () => {
    const chunks = segment(
      "担当者は案内板のUIを見直し、大がかりな調査票は使わない。",
      "ja",
      profile(10),
    );

    expect(chunks.map((chunk) => chunk.text).join("")).toBe(
      "担当者は案内板のUIを見直し、大がかりな調査票は使わない。",
    );
    for (const phrase of ["担当者", "案内板", "調査票"]) {
      expect(chunks.some((chunk) => chunk.text.includes(phrase))).toBe(true);
    }
    expect(chunks.some((chunk) => /(?:担当|案内|調査)$/u.test(chunk.text))).toBe(false);
  });

  it("does not split japanese past attributive chains", () => {
    const chunks = segment(
      "翌月、広場を横切るだけだった人の一部が、誰も使わない空間だった頃とは違うと気づいた。",
      "ja",
      profile(10),
    );

    expect(chunks.map((chunk) => chunk.text).join("")).toBe(
      "翌月、広場を横切るだけだった人の一部が、誰も使わない空間だった頃とは違うと気づいた。",
    );
    for (const phrase of ["横切るだけだった人", "空間だった頃"]) {
      expect(chunks.some((chunk) => chunk.text.includes(phrase))).toBe(true);
    }
    expect(chunks.some((chunk) => /(?:だ|だっ)$/u.test(chunk.text))).toBe(false);
  });

  it("does not strand a listed japanese attributive or start with a fused particle", () => {
    const chunks = segment(
      "大がかりな調査票は使わず、向かい合ったベンチでは短い会話が生まれた。",
      "ja",
      profile(10),
    );

    expect(chunks.map((chunk) => chunk.text).join("")).toBe(
      "大がかりな調査票は使わず、向かい合ったベンチでは短い会話が生まれた。",
    );
    expect(chunks.some((chunk) => chunk.text.includes("大がかりな調査票"))).toBe(true);
    expect(chunks.some((chunk) => chunk.text.endsWith("大がかりな"))).toBe(false);
    expect(chunks.some((chunk) => chunk.text.includes("ベンチでは"))).toBe(true);
    expect(chunks.some((chunk) => chunk.text.startsWith("では"))).toBe(false);
  });

  it("does not glue a japanese continuative form to the next noun in Latin-mixed text", () => {
    const chunks = segment("PWAを使い記事を読む。", "ja", profile(6));

    expect(chunks.map((chunk) => chunk.text).join("")).toBe("PWAを使い記事を読む。");
    expect(chunks.some((chunk) => chunk.text.includes("使い記事"))).toBe(false);
  });

  it("never crosses a japanese comma and caps a chunk at three content phrases", () => {
    const chunks = segment(
      "朝の電車で短い記事を開くと、最初の数行はゆっくり意味を確かめながら読む。",
      "ja",
      profile(100),
    );

    expect(chunks.every((chunk) => !/、.+/u.test(chunk.text))).toBe(true);
    expect(chunks.every((chunk) => chunk.atoms.filter((atom) => atom.kind === "content").length <= 3)).toBe(true);
  });

  it("keeps english phrase sizing unchanged while enforcing japanese limits", () => {
    const chunks = segment("calm readers build their own steady rhythm.", "en", profile(100));

    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.text).toBe("calm readers build their own steady rhythm.");
  });
});
