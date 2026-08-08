import { buildTerrain, segment } from "@crest/engine";
import type { Chunk, TerrainPoint, UserProfile } from "@crest/engine";
import { createLanguageFrequencyTable } from "../frequency/table.js";
import type { FrequencyExport } from "../frequency/table.js";
import { toReaderChunks } from "../reader/toReaderChunks.js";
import type { ReaderChunk } from "../reader/loop.js";

export interface PrepareRequest {
  type: "prepare";
  text: string;
  lang: "ja" | "en";
  profile: UserProfile;
  frequency?: FrequencyExport;
}

export interface PreparedResponse {
  type: "prepared";
  readerChunks: ReaderChunk[];
  /** updateProfile が学習に使う。ReaderChunk からは key を復元できないため両方返す。 */
  chunks: Chunk[];
  terrain: TerrainPoint[];
  frequency: FrequencyExport;
}

self.onmessage = (event: MessageEvent<PrepareRequest>) => {
  const request = event.data;
  if (request.type !== "prepare") return;

  // FrequencyTable はメソッドを持つため postMessage の構造化複製を越えられない。
  // 蓄積カウントだけを受け渡し、テーブル自体は Worker 内で組み立てる。
  const freq = createLanguageFrequencyTable(request.lang, request.frequency);

  // 地形を先に計算し、記録はそのあと。順序を逆にすると、いま読もうとしている
  // 文章の語がその場で「既知」になり、同じ文章の未知語コストが下がってしまう
  // (T3 で直した目的変数リークと同じ構図)。
  const chunks = segment(request.text, request.lang, request.profile);
  const terrain = buildTerrain(chunks, request.lang, request.profile, freq);
  freq.record(request.text, request.lang);

  const response: PreparedResponse = {
    type: "prepared",
    readerChunks: toReaderChunks(chunks, terrain),
    chunks,
    terrain,
    frequency: freq.export(),
  };
  self.postMessage(response);
};
