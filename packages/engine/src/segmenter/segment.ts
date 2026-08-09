import type { Atom, Chunk, UserProfile } from "../types.js";
import { chunkKey } from "../model/profile.js";
import { toAtoms } from "./atoms.js";
import { BREAK_COST, LAMBDA } from "./cost.js";
import { splitSentences } from "./sentences.js";

const MAX_LEN_MULTIPLIER = 2.5;

const FORMULAS_EN: readonly string[] = [
  "in order to",
  "as a result",
  "as well as",
  "according to",
  "due to",
  "rather than",
  "such as",
  "in terms of",
  "on the other hand",
  "for example",
  "for instance",
  "in addition to",
  "in contrast to",
  "with respect to",
  "by means of",
  "in spite of",
  "as long as",
  "even though",
  "so that",
  "provided that",
  "in case of",
  "in front of",
  "at least",
  "at most",
  "no longer",
  "not only",
  "as soon as",
  "in fact",
  "of course",
  "a number of",
];

const FORMULAS_JA: readonly string[] = [
  "に対して",
  "わけではない",
  "ことができる",
  "にもかかわらず",
  "において",
  "について",
  "によって",
  "のために",
  "に関して",
  "に基づいて",
  "に応じて",
  "に加えて",
  "に比べて",
  "を通じて",
  "をめぐって",
  "にわたって",
  "一方で",
  "そのため",
  "したがって",
  "たとえば",
  "つまり",
  "ということ",
  "かもしれない",
  "なければならない",
  "てはいけない",
  "ことになる",
  "ことにする",
  "ようになる",
  "だけでなく",
  "ばかりでなく",
];

interface AtomGroup {
  start: number;
  end: number;
  length: number;
  budget: number;
  contentUnits: number;
  rightBreakCost: number;
}

type FormulaTokenList = readonly (readonly string[])[];

const formulaTokenCache: Partial<Record<"ja" | "en", FormulaTokenList>> = {};

function atomLength(atom: Atom, lang: "ja" | "en"): number {
  if (lang === "en") {
    return atom.kind === "punct" ? 0 : 1;
  }

  return Array.from(atom.text).length;
}

/** Infinity 境界でつながる atom は、物理結合せず1つの DP 単位として扱う。 */
function toGroups(atoms: readonly Atom[], lang: "ja" | "en"): AtomGroup[] {
  const groups: AtomGroup[] = [];
  let start = 0;
  let length = 0;
  let contentUnits = 0;

  for (let index = 0; index < atoms.length; index += 1) {
    const atom = atoms[index];

    if (atom === undefined) {
      continue;
    }

    length += atomLength(atom, lang);
    if (atom.kind === "content") contentUnits += 1;

    if (Number.isFinite(atom.breakCost) || index === atoms.length - 1) {
      groups.push({
        start,
        end: index + 1,
        length,
        // 約物だけの group でも探索上は1単位を消費させ、計算量を有界に保つ。
        budget: Math.max(1, length),
        contentUnits,
        rightBreakCost: atom.breakCost,
      });
      start = index + 1;
      length = 0;
      contentUnits = 0;
    }
  }

  return groups;
}

function formulaTokens(lang: "ja" | "en"): FormulaTokenList {
  const cached = formulaTokenCache[lang];

  if (cached !== undefined) {
    return cached;
  }

  const formulas = lang === "en" ? FORMULAS_EN : FORMULAS_JA;
  const tokens = formulas.map((formula) =>
    toAtoms(formula, lang).map((atom) =>
      lang === "en" ? atom.text.toLowerCase() : atom.text,
    )
  );

  formulaTokenCache[lang] = tokens;
  return tokens;
}

/** 各 atom 位置から始まる定型表現について、終端 index を列挙する。 */
function formulaEndsByStart(
  atoms: readonly Atom[],
  lang: "ja" | "en",
): readonly (readonly number[])[] {
  const result: number[][] = Array.from(
    { length: atoms.length },
    () => [],
  );

  for (const tokens of formulaTokens(lang)) {
    if (tokens.length === 0 || tokens.length > atoms.length) {
      continue;
    }

    for (let start = 0; start + tokens.length <= atoms.length; start += 1) {
      let matches = true;

      for (let offset = 0; offset < tokens.length; offset += 1) {
        const atom = atoms[start + offset];
        const token = tokens[offset];
        const atomText = lang === "en" ? atom?.text.toLowerCase() : atom?.text;

        if (atomText !== token) {
          matches = false;
          break;
        }
      }

      if (matches) {
        result[start]?.push(start + tokens.length);
      }
    }
  }

  return result;
}

function makeChunk(
  text: string,
  atoms: readonly Atom[],
  start: number,
  end: number,
): Chunk {
  const chunkAtoms = atoms.slice(start, end);
  const first = chunkAtoms[0];
  const last = chunkAtoms[chunkAtoms.length - 1];

  if (first === undefined || last === undefined) {
    throw new Error("cannot create a chunk without atoms");
  }

  const chunkText = text.slice(first.start, last.start + last.text.length);

  return {
    text: chunkText,
    start: first.start,
    atoms: chunkAtoms,
    key: chunkKey(chunkText),
    rightBreakCost: last.breakCost,
  };
}

function optimizeSentence(
  text: string,
  atoms: readonly Atom[],
  lang: "ja" | "en",
  target: number,
): Chunk[] {
  const groups = toGroups(atoms, lang);

  if (groups.length === 0) {
    return [];
  }

  const maxLen = Math.max(1, Math.ceil(target * MAX_LEN_MULTIPLIER));
  const formulaEnds = formulaEndsByStart(atoms, lang);
  const costs = Array<number>(groups.length + 1).fill(Infinity);
  const chunkCounts = Array<number>(groups.length + 1).fill(Infinity);
  const previous = Array<number>(groups.length + 1).fill(-1);
  costs[0] = 0;
  chunkCounts[0] = 0;

  for (let endGroup = 1; endGroup <= groups.length; endGroup += 1) {
    const lastGroup = groups[endGroup - 1];

    if (lastGroup === undefined) {
      continue;
    }

    const rightBreakCost = atoms[lastGroup.end - 1]?.breakCost;

    if (rightBreakCost === undefined || !Number.isFinite(rightBreakCost)) {
      continue;
    }

    let length = 0;
    let budget = 0;
    let contentUnits = 0;
    let formulaBonus = 0;

    for (let startGroup = endGroup - 1; startGroup >= 0; startGroup -= 1) {
      const group = groups[startGroup];

      if (group === undefined) {
        continue;
      }

      // 日本語では読点をまたいで前後の節を1チャンクへ畳み込まない。
      if (
        lang === "ja" &&
        startGroup < endGroup - 1 &&
        group.rightBreakCost <= BREAK_COST.comma
      ) {
        break;
      }

      length += group.length;
      budget += group.budget;
      contentUnits += group.contentUnits;

      // 設計上の「1〜3文節」を、内容語を含む Infinity 連結 group 数で拘束する。
      if (lang === "ja" && contentUnits > 3 && startGroup !== endGroup - 1) {
        break;
      }

      // 単独の Infinity 連結 group は maxLen 超過でも切れないため必ず候補にする。
      if (budget > maxLen && startGroup !== endGroup - 1) {
        break;
      }

      for (let atomIndex = group.start; atomIndex < group.end; atomIndex += 1) {
        for (const formulaEnd of formulaEnds[atomIndex] ?? []) {
          if (formulaEnd <= lastGroup.end) {
            formulaBonus += 1;
          }
        }
      }

      const previousCost = costs[startGroup];

      if (previousCost === undefined || !Number.isFinite(previousCost)) {
        continue;
      }

      const delta = length - target;
      const candidateCost = previousCost +
        LAMBDA.len * delta * delta +
        LAMBDA.boundary * rightBreakCost -
        LAMBDA.formula * formulaBonus;
      const candidateChunkCount = (chunkCounts[startGroup] ?? Infinity) + 1;
      const currentCost = costs[endGroup] ?? Infinity;
      const currentChunkCount = chunkCounts[endGroup] ?? Infinity;
      const lowerCost = candidateCost < currentCost;
      const equalCost = Math.abs(candidateCost - currentCost) <= Number.EPSILON;

      if (
        lowerCost ||
        (equalCost && candidateChunkCount < currentChunkCount)
      ) {
        costs[endGroup] = candidateCost;
        chunkCounts[endGroup] = candidateChunkCount;
        previous[endGroup] = startGroup;
      }
    }
  }

  const ranges: Array<readonly [number, number]> = [];
  let cursor = groups.length;

  while (cursor > 0) {
    const startGroup = previous[cursor];
    const firstGroup = startGroup === undefined || startGroup < 0
      ? undefined
      : groups[startGroup];
    const lastGroup = groups[cursor - 1];

    if (startGroup === undefined || startGroup < 0 || firstGroup === undefined || lastGroup === undefined) {
      throw new Error("no valid chunking found");
    }

    ranges.push([firstGroup.start, lastGroup.end]);
    cursor = startGroup;
  }

  ranges.reverse();
  return ranges.map(([start, end]) => makeChunk(text, atoms, start, end));
}

function mergeChunks(text: string, chunks: readonly Chunk[]): Chunk {
  const first = chunks[0];
  const last = chunks[chunks.length - 1];

  if (first === undefined || last === undefined) {
    throw new Error("cannot merge an empty chunk list");
  }

  const atoms = chunks.flatMap((chunk) => chunk.atoms);
  const lastAtom = atoms[atoms.length - 1];

  if (lastAtom === undefined) {
    throw new Error("cannot merge chunks without atoms");
  }

  const mergedText = text.slice(first.start, lastAtom.start + lastAtom.text.length);

  return {
    text: mergedText,
    start: first.start,
    atoms,
    key: chunkKey(mergedText),
    rightBreakCost: last.rightBreakCost,
  };
}

function mergeAutomatized(
  text: string,
  chunks: readonly Chunk[],
  profile: UserProfile,
): Chunk[] {
  const result: Chunk[] = [];
  let index = 0;

  while (index < chunks.length) {
    const current = chunks[index];

    if (current === undefined || profile.stats[current.key]?.state !== "automatized") {
      if (current !== undefined) {
        result.push(current);
      }
      index += 1;
      continue;
    }

    let end = index + 1;

    while (end < chunks.length) {
      const left = chunks[end - 1];
      const next = chunks[end];

      if (
        left === undefined ||
        next === undefined ||
        left.rightBreakCost === BREAK_COST.sentence ||
        profile.stats[next.key]?.state !== "automatized"
      ) {
        break;
      }

      end += 1;
    }

    result.push(
      end - index > 1
        ? mergeChunks(text, chunks.slice(index, end))
        : current,
    );
    index = end;
  }

  return result;
}

/**
 * TODO(M1): 境界コスト DP によるチャンク化 (design-spec §2.2 パス3)。
 *
 *   cost = Σ_chunks [ λlen·(len − target)² + λboundary·breakCost(右端) − λformula·formulaBonus ]
 *
 * O(n × maxLen) の DP で最小化する。target は profile.targetChunkLen。
 * automatized なチャンク同士は結合を試す(§4.1 層1)。
 */
export function segment(text: string, lang: "ja" | "en", profile: UserProfile): Chunk[] {
  const target = Number.isFinite(profile.targetChunkLen) && profile.targetChunkLen > 0
    ? profile.targetChunkLen
    : 1;
  const chunks: Chunk[] = [];
  let searchFrom = 0;

  for (const sentence of splitSentences(text, lang)) {
    const sentenceStart = text.indexOf(sentence, searchFrom);

    if (sentenceStart < 0) {
      throw new Error("sentence offset could not be resolved");
    }

    const atoms = toAtoms(sentence, lang).map((atom) => ({
      ...atom,
      start: atom.start + sentenceStart,
    }));
    chunks.push(...optimizeSentence(text, atoms, lang, target));
    searchFrom = sentenceStart + sentence.length;
  }

  return mergeAutomatized(text, chunks, profile);
}
