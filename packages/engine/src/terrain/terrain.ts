import type { Atom, Chunk, ChunkFeatures, TerrainPoint, UserProfile } from "../types.js";

/** 基礎表示時間の下限 (ms)。どんなに慣れてもこれ以下にはしない。 */
export const T_MIN = 180;
/** 1文字/1語あたりの基礎コスト (ms) */
export const T_PER_UNIT = 42;

const AUTOMATIZED_DISCOUNT = 0.7;
const NOVEL_TERM_ZIPF_THRESHOLD = 3;
const CLAUSE_MARKERS = new Set([
  "and", "but", "or", "so", "because", "although", "though", "while", "when",
  "if", "unless", "until", "since", "that", "which", "who", "whom", "whose", "where",
  "しかし", "だが", "そして", "また", "ただし", "つまり", "なぜなら", "したがって", "一方",
]);
const UNITS = new Set([
  "ms", "s", "min", "h", "hz", "kg", "g", "mg", "km", "m", "cm", "mm", "%",
  "秒", "分", "時間", "％",
]);
const NEGATIONS = /\b(?:not|no|never|without)\b/iu;
const JAPANESE_NEGATION_SUFFIXES = /(?:ない|なかっ|ません)$/u;
const CONTRASTS = /\b(?:however|but|although|though|yet)\b|(?:だが|しかし|けれど|一方)/iu;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.min(1, Math.max(0, value));
}

function lower(text: string): string {
  return text.toLowerCase();
}

function contentAtoms(chunk: Chunk): readonly Atom[] {
  return chunk.atoms.filter((atom) => atom.kind === "content");
}

function chunkLength(chunk: Chunk, lang: "ja" | "en"): number {
  const nonPunctuation = chunk.atoms.filter((atom) => atom.kind !== "punct");

  if (lang === "en") {
    return nonPunctuation.length;
  }

  return Array.from(chunk.text).filter((character) => !/\s/u.test(character)).length;
}

function lexicalFeature(
  atoms: readonly Atom[],
  freq: FrequencyTable,
): { value: number; hasUnknownWord: boolean } {
  let lowestZipf = Infinity;
  let hasUnknownWord = false;

  for (const atom of atoms) {
    const zipf = freq.zipf(atom.text);

    if (zipf === undefined) {
      hasUnknownWord = true;
      continue;
    }
    lowestZipf = Math.min(lowestZipf, zipf);
  }

  if (hasUnknownWord) {
    return { value: 1, hasUnknownWord };
  }
  if (lowestZipf === Infinity) {
    return { value: 0, hasUnknownWord };
  }

  return { value: clamp01((7 - lowestZipf) / 7), hasUnknownWord };
}

function syntacticFeature(chunk: Chunk, atoms: readonly Atom[]): number {
  const nonPunctuationCount = chunk.atoms.filter((atom) => atom.kind !== "punct").length;
  const depth = clamp01(
    atoms.filter((atom) => CLAUSE_MARKERS.has(lower(atom.text))).length / 2,
  );
  const clauseEnd = chunk.rightBreakCost <= 2 ? 1 : 0;
  const contentDensity = atoms.length / Math.max(1, nonPunctuationCount);

  return clamp01((depth + clauseEnd + contentDensity) / 3);
}

function surprisalFeature(chunk: Chunk): number {
  let consecutiveContentPairs = 0;

  // TODO(M2): バイグラム表を注入し、隣接 atom ペアの対数確率平均に置き換える。
  for (let index = 1; index < chunk.atoms.length; index += 1) {
    const previous = chunk.atoms[index - 1];
    const current = chunk.atoms[index];

    if (previous?.kind === "content" && current?.kind === "content") {
      consecutiveContentPairs += 1;
    }
  }

  return clamp01(consecutiveContentPairs / Math.max(1, chunk.atoms.length - 1));
}

function informationFeature(chunk: Chunk): number {
  const tokens = chunk.atoms.map((atom) => lower(atom.text));
  const signals = [
    /\p{N}/u.test(chunk.text),
    tokens.some((token) => UNITS.has(token)),
    tokens.some((token) =>
      NEGATIONS.test(token) ||
      JAPANESE_NEGATION_SUFFIXES.test(token) ||
      token === "ぬ" ||
      token === "ず"
    ),
    CONTRASTS.test(chunk.text),
    /\p{S}/u.test(chunk.text),
  ];

  return signals.filter(Boolean).length / signals.length;
}

function isNovelTerm(atom: Atom, freq: FrequencyTable): boolean {
  if (atom.kind !== "content") {
    return false;
  }

  const zipf = freq.zipf(atom.text);

  return zipf === undefined || zipf < NOVEL_TERM_ZIPF_THRESHOLD;
}

function topicShift(
  content: ReadonlySet<string>,
  previousContent: ReadonlySet<string> | undefined,
): number {
  if (content.size === 0 || previousContent === undefined || previousContent.size === 0) {
    return 0;
  }

  let overlap = 0;

  for (const word of content) {
    if (previousContent.has(word)) {
      overlap += 1;
    }
  }

  return 1 - overlap / content.size;
}

/**
 * 語彙頻度の参照。engine はデータを同梱せず、呼び出し側から注入される。
 * これにより engine は依存ゼロ・データゼロを保てる。
 */
export interface FrequencyTable {
  /** Zipf 頻度 (1.0〜7.0 程度)。表にない語は undefined */
  zipf(word: string): number | undefined;
  /** 表に含まれる語数(未知語スパイクの正規化に使う) */
  readonly size: number;
}

/**
 * チャンク列から、design-spec §3.2 の特徴量に基づく未平滑 terrain を生成する。
 *
 *   T0(c) = T_MIN + T_PER_UNIT*len(c) * (1 + Sum_k wk*fk(c))
 *
 * 個人モデルに automatized として記録済みのチャンクは割引(下限 T_MIN)。
 * 出力は移動平均をかける前の生値。平滑化は描画側の責務。
 */
export function buildTerrain(
  chunks: readonly Chunk[],
  lang: "ja" | "en",
  profile: UserProfile,
  freq: FrequencyTable,
): TerrainPoint[] {
  const terrain: TerrainPoint[] = [];
  const seenNovelTerms = new Set<string>();
  let previousContent: ReadonlySet<string> | undefined;

  for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex += 1) {
    const chunk = chunks[chunkIndex];

    if (chunk === undefined) {
      continue;
    }

    const content = contentAtoms(chunk);
    const lexical = lexicalFeature(content, freq);
    const words = new Set(content.map((atom) => lower(atom.text)));
    const novelTerms = content
      .filter((atom) => isNovelTerm(atom, freq))
      .map((atom) => lower(atom.text));
    const hasFirstNovelTerm = novelTerms.some((term) => !seenNovelTerms.has(term));
    const features: ChunkFeatures = {
      lexical: lexical.value,
      syntactic: syntacticFeature(chunk, content),
      surprisal: surprisalFeature(chunk),
      information: informationFeature(chunk),
      discourse: clamp01((Number(hasFirstNovelTerm) + topicShift(words, previousContent)) / 2),
    };
    const weightedFeatures =
      profile.weights.lexical * features.lexical +
      profile.weights.syntactic * features.syntactic +
      profile.weights.surprisal * features.surprisal +
      profile.weights.information * features.information +
      profile.weights.discourse * features.discourse;
    const rawT0 = T_MIN + T_PER_UNIT * chunkLength(chunk, lang) * (1 + weightedFeatures);
    const discountedT0 = profile.stats[chunk.key]?.state === "automatized"
      ? rawT0 * AUTOMATIZED_DISCOUNT
      : rawT0;

    terrain.push({
      chunkIndex,
      t0: Math.max(T_MIN, discountedT0),
      features,
      hasUnknownWord: lexical.hasUnknownWord,
    });
    for (const term of novelTerms) {
      seenNovelTerms.add(term);
    }
    previousContent = words;
  }

  return terrain;
}
