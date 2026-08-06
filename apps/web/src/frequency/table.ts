export type FrequencyLanguage = "en" | "ja";
import type { FrequencyTable } from "@crest/engine";
export type { FrequencyTable } from "@crest/engine";
import { SEED_FREQUENCIES as EN_SEED, SEED_TOTAL as EN_TOTAL } from "./en-seed";
import { SEED_FREQUENCIES as JA_SEED, SEED_TOTAL as JA_TOTAL } from "./ja-seed";
export type SeedEntry = readonly [word: string, count: number];
export interface FrequencyExport { version: 1; counts: Record<string, number>; totalTokens: number; }

const MIN_PERSONAL_COUNT = 20;
export function normalizeWord(word: string): string {
  return word.normalize("NFKC").toLocaleLowerCase();
}
const zipf = (count: number, total: number) => Math.min(8, Math.max(0, Math.log10((count / Math.max(1, total)) * 1e9)));

export function tokenize(text: string, lang: FrequencyLanguage): string[] {
  const normalized = normalizeWord(text);
  if (lang === "en") return normalized.match(/[\p{L}\p{N}]+(?:['’][\p{L}]+)?/gu) ?? [];
  return normalized.match(/[A-Za-z0-9]+|[\u3040-\u30ff\u3400-\u9fff]+/gu) ?? [];
}

export function createFrequencyTable(seeds: readonly SeedEntry[], initialCounts: Readonly<Record<string, number>> = {}, seedTotalTokens?: number, initialTotalTokens?: number) {
  const seed = new Map(seeds.map(([word, count]) => [normalizeWord(word), count] as const));
  const seedTotal = seedTotalTokens ?? seeds.reduce((sum, [, count]) => sum + count, 0);
  const counts = new Map(Object.entries(initialCounts).map(([word, count]) => [normalizeWord(word), Math.floor(count)] as const));
  let totalTokens = initialTotalTokens ?? [...counts.values()].reduce((sum, count) => sum + count, 0);
  const table: FrequencyTable & { record(text: string, lang: FrequencyLanguage): void; export(): FrequencyExport } = {
    zipf(word: string) {
      const personal = counts.get(normalizeWord(word));
      if (personal !== undefined && personal >= MIN_PERSONAL_COUNT) return zipf(personal, totalTokens);
      const seeded = seed.get(normalizeWord(word));
      return seeded === undefined ? undefined : zipf(seeded, seedTotal);
    },
    record(text: string, lang: FrequencyLanguage) {
      for (const token of tokenize(text, lang)) { const normalized = normalizeWord(token); counts.set(normalized, (counts.get(normalized) ?? 0) + 1); totalTokens += 1; }
    },
    export(): FrequencyExport { return { version: 1, counts: Object.fromEntries(counts), totalTokens }; },
  };
  return table;
}

/** Public language factory: callers do not need to know bundled seed arrays. */
export function createLanguageFrequencyTable(lang: FrequencyLanguage, personal?: FrequencyExport) {
  const seeds = lang === "en" ? EN_SEED : JA_SEED;
  const total = lang === "en" ? EN_TOTAL : JA_TOTAL;
  return createFrequencyTable(seeds, personal?.counts ?? {}, total, personal?.totalTokens);
}

export function exportFrequencyTable(table: { export(): FrequencyExport }): string { return JSON.stringify(table.export()); }
export function importFrequencyTable(text: string): FrequencyExport {
  const value: unknown = JSON.parse(text);
  if (typeof value !== "object" || value === null || (value as { version?: unknown }).version !== 1) throw new TypeError("Unsupported frequency export");
  const counts = (value as { counts?: unknown }).counts;
  if (typeof counts !== "object" || counts === null || Array.isArray(counts)) throw new TypeError("Invalid counts");
  const clean = Object.fromEntries(Object.entries(counts).filter(([, count]) => typeof count === "number" && Number.isFinite(count) && count > 0));
  const totalTokens = (value as { totalTokens?: unknown }).totalTokens;
  if (typeof totalTokens !== "number" || !Number.isFinite(totalTokens) || totalTokens < 0) throw new TypeError("Invalid totalTokens");
  return { version: 1, counts: clean, totalTokens };
}
