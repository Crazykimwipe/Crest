import type { UserProfile } from "@crest/engine";
import { createLanguageFrequencyTable } from "../frequency/table.js";
import { prepareReaderChunks } from "../reader/toReaderChunks.js";
import type { ReaderChunk } from "../reader/loop.js";

export interface PrepareRequest {
  type: "prepare";
  text: string;
  lang: "ja" | "en";
  profile: UserProfile;
}

export interface PreparedResponse {
  type: "prepared";
  chunks: ReaderChunk[];
}

self.onmessage = (event: MessageEvent<PrepareRequest>) => {
  const request = event.data;

  if (request.type === "prepare") {
    // 頻度表は Worker 内で構築する。FrequencyTable はメソッドを持つため
    // postMessage の structured clone を越えて渡せない。
    // 個人の蓄積頻度の永続化は別タスクなので、当面 seed のみで組み立てる。
    const freq = createLanguageFrequencyTable(request.lang);
    const response: PreparedResponse = {
      type: "prepared",
      chunks: prepareReaderChunks(request.text, request.lang, request.profile, freq),
    };
    self.postMessage(response);
  }
};
