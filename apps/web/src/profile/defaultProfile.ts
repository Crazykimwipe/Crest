import type { FeatureWeights, UserProfile } from "@crest/engine";
import { DEFAULT_BASE_SPEED } from "./cruise.js";

/**
 * 初回セッション用の既定プロファイル。
 * targetChunkLen は design-spec §2.2 の目安値の中央付近(日本語 8〜14 文字 / 英語 3〜5 語)。
 * weights は根拠となる初期値の指定が仕様にないため、全特徴量を等しく 1.0 とする
 * ニュートラルな出発点とした(要判断: T3 の SGD がここから学習していく)。
 * 個人モデルの永続化は別タスク。呼び出しごとにこの既定値から始まる。
 */
const DEFAULT_TARGET_CHUNK_LEN: Readonly<Record<"ja" | "en", number>> = {
  ja: 10,
  en: 4,
};

const DEFAULT_PROFILE_SPEED: Readonly<Record<"ja" | "en", number>> = {
  ja: 480,
  en: DEFAULT_BASE_SPEED,
};

const NEUTRAL_WEIGHTS: FeatureWeights = {
  lexical: 1,
  syntactic: 1,
  surprisal: 1,
  information: 1,
  discourse: 1,
};

export function createDefaultProfile(lang: "ja" | "en"): UserProfile {
  return {
    baseSpeed: DEFAULT_PROFILE_SPEED[lang],
    targetChunkLen: DEFAULT_TARGET_CHUNK_LEN[lang],
    weights: { ...NEUTRAL_WEIGHTS },
    stats: {},
  };
}
