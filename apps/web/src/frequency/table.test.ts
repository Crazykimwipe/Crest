import { describe, expect, it } from "vitest";
import { createFrequencyTable, createLanguageFrequencyTable, exportFrequencyTable, importFrequencyTable, normalizeWord, tokenize } from "./table";

describe("frequency table", () => {
  it("handles English and Japanese, including Latin mixed Japanese", () => {
    expect(tokenize("The model reads quickly", "en")).toEqual(["the", "model", "reads", "quickly"]);
    expect(tokenize("PWAを使う", "ja")).toEqual(["pwa", "を使う"]);
  });
  it("uses seed values until the 20th personal occurrence, then overrides", () => {
    const table = createFrequencyTable([["model", 10]], {}, 1000);
    const seedZipf = table.zipf("model");
    table.record("model ".repeat(19), "en");
    expect(table.zipf("model")).toBe(seedZipf);
    table.record("model", "en");
    expect(table.zipf("model")).not.toBe(seedZipf);
  });
  it("round-trips personal counts and totalTokens", () => {
    const table = createFrequencyTable([["読書", 10]], {}, 10);
    table.record("読書 読書", "ja");
    const restored = importFrequencyTable(exportFrequencyTable(table));
    const replay = createFrequencyTable([["読書", 10]], restored.counts, 10, restored.totalTokens);
    expect(restored.totalTokens).toBe(2);
    expect(restored.counts.読書).toBe(2);
    expect(replay.zipf("読書")).toBe(table.zipf("読書"));
  });
  it("looks up real bundled English and Japanese seeds", () => {
    expect(createLanguageFrequencyTable("en").zipf("the")).toBeDefined();
    expect(createLanguageFrequencyTable("ja").zipf("いく")).toBeDefined();
  });
  it("normalizes Latin mixed Japanese seed and personal counts", () => {
    const seeded = createFrequencyTable([["PWA", 100]], {}, 1000);
    const seedToken = tokenize("Ｐｗａを使う", "ja")[0];
    expect(seedToken).toBe("pwa");
    expect(seeded.zipf(seedToken!)).toBe(seeded.zipf("PWA"));

    const table = createFrequencyTable([["PWA", 1]], {}, 1_000_000_000);
    const seedZipf = table.zipf(normalizeWord(seedToken!));
    for (let index = 0; index < 19; index += 1) table.record(index % 2 === 0 ? "PWAを使う" : "ｐｗａを使う", "ja");
    expect(table.zipf(normalizeWord(seedToken!))).toBe(seedZipf);
    table.record("Ｐｗａを使う", "ja");
    expect(table.zipf(normalizeWord(seedToken!))).not.toBe(seedZipf);
  });
});
