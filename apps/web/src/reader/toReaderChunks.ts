import type { Chunk, FrequencyTable, TerrainPoint, UserProfile } from "@crest/engine";
import { buildTerrain, segment } from "@crest/engine";
import type { ReaderChunk } from "./loop.js";

/**
 * rightBreakCost がこの値以下なら、次のチャンクは新しい節の先頭とみなす。
 * engine の BREAK_COST.sentence(0) / comma(1) / conjunction(2) に合わせている。
 * packages/engine の cost.ts を変更した場合はこの値も見直すこと。
 */
const CLAUSE_BOUNDARY_THRESHOLD = 2;

/**
 * engine の Chunk[] と TerrainPoint[] を、読書ループが読める ReaderChunk[] に変換する。
 * chunks と terrain は同じ長さ・同じ並びであることを前提とする(buildTerrain の契約)。
 */
export function toReaderChunks(
  chunks: readonly Chunk[],
  terrain: readonly TerrainPoint[],
): ReaderChunk[] {
  if (chunks.length !== terrain.length) {
    throw new RangeError("chunks and terrain must have the same length");
  }

  return chunks.map((chunk, index) => {
    const point = terrain[index];
    if (point === undefined) {
      throw new RangeError(`missing terrain point at index ${index}`);
    }

    const previous = chunks[index - 1];
    const startsClause = index === 0 ||
      (previous !== undefined && previous.rightBreakCost <= CLAUSE_BOUNDARY_THRESHOLD);

    return startsClause
      ? { text: chunk.text, plannedMs: point.t0, startsClause: true }
      : { text: chunk.text, plannedMs: point.t0 };
  });
}

/**
 * 貼り付けられたテキストから、読書ループへ渡せる ReaderChunk[] を組み立てる。
 * segment と buildTerrain を直列に呼ぶだけの薄い合成。Worker から呼ばれる想定。
 */
export function prepareReaderChunks(
  text: string,
  lang: "ja" | "en",
  profile: UserProfile,
  freq: FrequencyTable,
): ReaderChunk[] {
  const chunks = segment(text, lang, profile);
  const terrain = buildTerrain(chunks, lang, profile, freq);
  return toReaderChunks(chunks, terrain);
}
