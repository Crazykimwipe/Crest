import { describe, expect, it } from "vitest";
import { segment } from "@crest/engine";
import { createDefaultProfile } from "../profile/defaultProfile.js";
import { SAMPLE_TEXTS, sampleTextFor } from "./sampleText.js";

describe("sampleTextFor", () => {
  it("uses Japanese for auto/ja and English for en", () => {
    expect(sampleTextFor("auto")).toEqual({ lang: "ja", text: SAMPLE_TEXTS.ja });
    expect(sampleTextFor("ja")).toEqual({ lang: "ja", text: SAMPLE_TEXTS.ja });
    expect(sampleTextFor("en")).toEqual({ lang: "en", text: SAMPLE_TEXTS.en });
  });

  it.each(["ja", "en"] as const)("produces a %s sample of 20 to 40 chunks", (lang) => {
    const text = SAMPLE_TEXTS[lang];
    const chunks = segment(text, lang, createDefaultProfile(lang));

    expect(chunks.length).toBeGreaterThanOrEqual(20);
    expect(chunks.length).toBeLessThanOrEqual(40);
    expect(chunks.map((chunk) => chunk.text).join("").replace(/\s/gu, ""))
      .toBe(text.replace(/\s/gu, ""));
  });

  it("keeps a Latin-mixed Japanese example", () => {
    expect(SAMPLE_TEXTS.ja).toContain("PWAを使う");
  });
});
