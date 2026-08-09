import { describe, expect, it } from "vitest";
import { segment } from "@crest/engine";
import { createLanguageFrequencyTable } from "../frequency/table.js";
import { baseSpeedToCruiseMultiplier } from "../profile/cruise.js";
import { createDefaultProfile } from "../profile/defaultProfile.js";
import { prepareReaderChunks } from "../reader/toReaderChunks.js";
import { SAMPLE_TEXTS, sampleTextFor } from "./sampleText.js";

describe("sampleTextFor", () => {
  it("uses Japanese for auto/ja and English for en", () => {
    expect(sampleTextFor("auto")).toEqual({ lang: "ja", text: SAMPLE_TEXTS.ja });
    expect(sampleTextFor("ja")).toEqual({ lang: "ja", text: SAMPLE_TEXTS.ja });
    expect(sampleTextFor("en")).toEqual({ lang: "en", text: SAMPLE_TEXTS.en });
  });

  it.each([
    ["ja", 55, 75],
    ["en", 48, 65],
  ] as const)("produces a substantial %s sample", (lang, minimum, maximum) => {
    const text = SAMPLE_TEXTS[lang];
    const chunks = segment(text, lang, createDefaultProfile(lang));

    expect(chunks.length).toBeGreaterThanOrEqual(minimum);
    expect(chunks.length).toBeLessThanOrEqual(maximum);
    expect(chunks.map((chunk) => chunk.text).join("").replace(/\s/gu, ""))
      .toBe(text.replace(/\s/gu, ""));
  });

  it("keeps coherent Japanese phrases and a Latin-mixed example", () => {
    const chunks = segment(SAMPLE_TEXTS.ja, "ja", createDefaultProfile("ja"));
    const texts = chunks.map((chunk) => chunk.text);

    expect(SAMPLE_TEXTS.ja).toContain("UIを見直す");
    expect(texts).toContain("一つの問いを");
    expect(texts).toContain("三つだけ書く。");
    for (const phrase of ["担当者", "案内板", "調査票", "横切るだけだった人", "空間だった頃"]) {
      expect(texts.some((text) => text.includes(phrase))).toBe(true);
    }
    expect(texts.some((text) => /(?:担当|案内|調査|だ|だっ)$/u.test(text))).toBe(false);
  });

  it.each(["ja", "en"] as const)("keeps the %s sample long enough to adjust the pace", (lang) => {
    const profile = createDefaultProfile(lang);
    const chunks = prepareReaderChunks(
      SAMPLE_TEXTS[lang],
      lang,
      profile,
      createLanguageFrequencyTable(lang),
    );
    const initialSpeed = baseSpeedToCruiseMultiplier(profile.baseSpeed) * 0.9;
    const initialSeconds = chunks.reduce((sum, chunk) => sum + chunk.plannedMs, 0)
      / initialSpeed
      / 1_000;

    // 2.5秒ごとの自動加速で実時間はさらに短くなる。ここでは文量の大きな退行を防ぐ。
    expect(initialSeconds).toBeGreaterThanOrEqual(35);
    expect(initialSeconds).toBeLessThanOrEqual(55);
  });

  it.each(["ja", "en"] as const)(
    "keeps a varied %s terrain even when learned feature costs reach their lower bound",
    (lang) => {
      const profile = createDefaultProfile(lang);
      profile.weights = {
        lexical: 0,
        syntactic: 0,
        surprisal: 0,
        information: 0,
        discourse: 0,
      };
      const chunks = prepareReaderChunks(
        SAMPLE_TEXTS[lang],
        lang,
        profile,
        createLanguageFrequencyTable(lang),
      );

      expect(new Set(chunks.map((chunk) => Math.round(chunk.plannedMs))).size).toBeGreaterThan(1);
    },
  );
});
