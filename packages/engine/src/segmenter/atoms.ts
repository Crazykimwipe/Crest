import type { Atom } from "../types.js";
import {
  BREAK_COST,
  CLAUSE_MARKERS_EN,
  CLAUSE_MARKERS_JA,
} from "./cost.js";

/** 直前の自立語と同じチャンクに保つ日本語の機能語。 */
export const JA_ENCLITICS: readonly string[] = [
  "は", "が", "を", "に", "へ", "と", "で", "も", "や", "の", "から", "まで", "より",
  "だけ", "ので", "のに", "けど", "けれど", "ば", "たら", "なら", "ても", "でも", "では",
  "です", "ます", "だ", "っ", "た", "である", "した", "して", "する", "され", "れる", "られる",
  "ない", "なかっ", "たい", "そう", "よう", "こと", "もの", "ため",
  "ず", "ぬ", "ながら", "らしい",
];

/** Intl.Segmenter が分けても、直後の内容語と同じ複合語として保つ日本語の接頭要素。 */
export const JA_CONTENT_PROCLITICS: readonly string[] = ["ひと", "一"];

/** ICU が複合名詞から分ける、誤接着しにくい生産的な末尾要素。 */
export const JA_COMPOUND_TAILS: readonly string[] = ["者", "板", "票"];

/** 直後の名詞を修飾する機能語形。 */
const JA_ADNOMINAL_ENDINGS: readonly string[] = ["た"];

/** 直後の内容語を修飾し、それだけをチャンク末尾に残さない日本語の連体語。 */
export const JA_ATTRIBUTIVES: readonly string[] = [
  "この", "その", "あの", "どの", "同じ", "ある", "いわゆる",
  "短い", "新しい", "難しい", "静かな", "心地よい", "大切な", "大がかりな",
];

/** 次の内容語と同じチャンクに保つ英語の機能語。 */
export const EN_PROCLITICS: readonly string[] = [
  "a", "an", "the", "this", "that", "these", "those",
  "of", "in", "on", "at", "to", "for", "with", "by", "from", "into", "about",
  "my", "your", "his", "her", "its", "our", "their",
];

interface DraftAtom {
  text: string;
  start: number;
  end: number;
  kind: Atom["kind"];
}

interface JapaneseSegment {
  text: string;
  start: number;
  end: number;
  wordLike: boolean;
}

function isWhitespace(text: string): boolean {
  return /^\s+$/u.test(text);
}

function isPunctuation(text: string): boolean {
  return /^[\p{P}\p{S}]+$/u.test(text);
}

function isSentenceTerminator(text: string): boolean {
  return text === "." || text === "!" || text === "?" || text === "。" ||
    text === "！" || text === "？" || text === "…";
}

function isCommaLike(text: string): boolean {
  return text === "," || text === ":" || text === ";" || text === "、" ||
    text === "，" || text === "：" || text === "；";
}

function isJapaneseFunction(text: string): boolean {
  return JA_ENCLITICS.includes(text);
}

function isJapaneseContentProclitic(text: string): boolean {
  return JA_CONTENT_PROCLITICS.includes(text);
}

function isJapaneseCompoundTail(text: string): boolean {
  return JA_COMPOUND_TAILS.includes(text);
}

function isJapaneseAdnominalEnding(text: string): boolean {
  return JA_ADNOMINAL_ENDINGS.includes(text);
}

function isJapaneseAttributive(text: string): boolean {
  return JA_ATTRIBUTIVES.includes(text);
}

function isEnglishProclitic(text: string): boolean {
  return EN_PROCLITICS.includes(text.toLowerCase());
}

function isHiragana(text: string): boolean {
  return /^\p{Script=Hiragana}+$/u.test(text);
}

function containsHan(text: string): boolean {
  return /\p{Script=Han}/u.test(text);
}

function splitNonWordSegment(text: string, start: number): JapaneseSegment[] {
  const result: JapaneseSegment[] = [];
  let offset = start;

  for (const character of text) {
    const end = offset + character.length;
    if (!isWhitespace(character)) {
      result.push({ text: character, start: offset, end, wordLike: false });
    }
    offset = end;
  }

  return result;
}

function japaneseSegments(sentence: string): JapaneseSegment[] {
  const segmenter = new Intl.Segmenter("ja", { granularity: "word" });
  const result: JapaneseSegment[] = [];

  for (const part of segmenter.segment(sentence)) {
    const end = part.index + part.segment.length;
    if (part.isWordLike) {
      result.push({
        text: part.segment,
        start: part.index,
        end,
        wordLike: true,
      });
    } else {
      result.push(...splitNonWordSegment(part.segment, part.index));
    }
  }

  return result;
}

/** ICU が「読/め/ば」のように分けた場合も、機能語ではない活用語幹だけを戻す。 */
function shouldMergeJapaneseStemContinuation(
  previous: DraftAtom | undefined,
  current: JapaneseSegment,
): previous is DraftAtom {
  if (
    previous === undefined ||
    previous.kind !== "content" ||
    previous.end !== current.start ||
    !current.wordLike ||
    isJapaneseFunction(current.text) ||
    !containsHan(previous.text) ||
    !isHiragana(current.text)
  ) {
    return false;
  }

  return Array.from(current.text).length <= 2;
}

function toJapaneseDrafts(sentence: string): DraftAtom[] {
  const drafts: DraftAtom[] = [];

  for (const segment of japaneseSegments(sentence)) {
    if (!segment.wordLike) {
      drafts.push({
        text: segment.text,
        start: segment.start,
        end: segment.end,
        kind: "punct",
      });
      continue;
    }

    const kind: Atom["kind"] = isJapaneseFunction(segment.text)
      ? "function"
      : "content";
    const previous = drafts[drafts.length - 1];

    if (
      kind === "content" &&
      shouldMergeJapaneseStemContinuation(previous, segment)
    ) {
      drafts[drafts.length - 1] = {
        ...previous,
        text: previous.text + segment.text,
        end: segment.end,
      };
      continue;
    }

    drafts.push({
      text: segment.text,
      start: segment.start,
      end: segment.end,
      kind,
    });
  }

  return drafts;
}

function toEnglishDrafts(sentence: string): DraftAtom[] {
  const drafts: DraftAtom[] = [];
  const tokenPattern =
    /[\p{L}\p{M}\p{N}]+(?:[’'-][\p{L}\p{M}\p{N}]+)*|[^\s]/gu;

  for (const match of sentence.matchAll(tokenPattern)) {
    const text = match[0];
    const start = match.index;

    drafts.push({
      text,
      start,
      end: start + text.length,
      kind: isPunctuation(text)
        ? "punct"
        : isEnglishProclitic(text)
          ? "function"
          : "content",
    });
  }

  return drafts;
}

function isJapaneseSubordinateEnding(text: string): boolean {
  return text === "ので" || text === "のに" || text === "けど" ||
    text === "けれど" || text === "ば" || text === "たら" ||
    text === "なら" || text === "ても" || text === "でも" ||
    text === "ながら";
}

function isEnglishMarker(text: string): boolean {
  return CLAUSE_MARKERS_EN.includes(text.toLowerCase());
}

function hasEnglishContentAhead(
  drafts: readonly DraftAtom[],
  index: number,
): boolean {
  for (let i = index + 1; i < drafts.length; i += 1) {
    const candidate = drafts[i];

    if (candidate === undefined) {
      return false;
    }
    if (candidate.kind === "punct" || isEnglishMarker(candidate.text)) {
      return false;
    }
    if (candidate.kind === "content") {
      return true;
    }
  }

  return false;
}

function punctuationBreakCost(text: string): number {
  if (isSentenceTerminator(text)) {
    return BREAK_COST.sentence;
  }
  if (isCommaLike(text)) {
    return BREAK_COST.comma;
  }

  return BREAK_COST.phrase;
}

function englishBreakCost(
  drafts: readonly DraftAtom[],
  index: number,
): number {
  const current = drafts[index];
  const next = drafts[index + 1];

  if (current === undefined || next === undefined) {
    return BREAK_COST.sentence;
  }
  if (
    isEnglishProclitic(current.text) &&
    hasEnglishContentAhead(drafts, index)
  ) {
    return BREAK_COST.forbidden;
  }
  if (next.kind === "punct") {
    return BREAK_COST.inner;
  }

  const nextText = next.text.toLowerCase();

  if (nextText === "and" || nextText === "or") {
    return BREAK_COST.coordination;
  }
  if (CLAUSE_MARKERS_EN.includes(nextText)) {
    return BREAK_COST.conjunction;
  }
  if (next.kind === "function") {
    return BREAK_COST.phrase;
  }

  return BREAK_COST.inner;
}

function japaneseBreakCost(
  current: DraftAtom,
  next: DraftAtom,
): number {
  if (
    current.kind === "content" &&
    next.kind === "content" &&
    current.end === next.start &&
    (
      isJapaneseContentProclitic(current.text) ||
      isJapaneseAttributive(current.text)
    )
  ) {
    return BREAK_COST.forbidden;
  }
  if (
    current.kind === "content" &&
    next.kind === "content" &&
    current.end === next.start &&
    isJapaneseCompoundTail(next.text)
  ) {
    return BREAK_COST.forbidden;
  }
  if (next.kind === "function" && current.end === next.start) {
    return BREAK_COST.forbidden;
  }
  if (next.kind === "punct") {
    return BREAK_COST.forbidden;
  }
  if (CLAUSE_MARKERS_JA.includes(next.text)) {
    return BREAK_COST.conjunction;
  }
  if (
    current.kind === "function" &&
    next.kind === "content" &&
    current.end === next.start &&
    isJapaneseAdnominalEnding(current.text)
  ) {
    return BREAK_COST.forbidden;
  }
  if (current.kind === "function") {
    if (current.text === "や" || current.text === "と") {
      return BREAK_COST.coordination;
    }
    if (isJapaneseSubordinateEnding(current.text)) {
      return BREAK_COST.conjunction;
    }

    return BREAK_COST.phrase;
  }

  return BREAK_COST.inner;
}

function breakCostAt(
  drafts: readonly DraftAtom[],
  index: number,
  lang: "ja" | "en",
): number {
  const current = drafts[index];
  const next = drafts[index + 1];

  if (current === undefined || next === undefined) {
    return BREAK_COST.sentence;
  }
  if (current.kind === "punct") {
    return punctuationBreakCost(current.text);
  }

  return lang === "ja"
    ? japaneseBreakCost(current, next)
    : englishBreakCost(drafts, index);
}

/**
 * 文を DP 入力用の atom 列へ分割する。
 * ja: Intl.Segmenter の word 分割を使い、機能語は別 atom のまま直前境界を禁止する。
 * en: 空白ベースで語と約物を分け、proclitic は別 atom のまま次の内容語までの境界を禁止する。
 */
export function toAtoms(sentence: string, lang: "ja" | "en"): Atom[] {
  const drafts = lang === "ja"
    ? toJapaneseDrafts(sentence)
    : toEnglishDrafts(sentence);

  return drafts.map((draft, index) => ({
    text: draft.text,
    start: draft.start,
    breakCost: breakCostAt(drafts, index, lang),
    kind: draft.kind,
  }));
}
