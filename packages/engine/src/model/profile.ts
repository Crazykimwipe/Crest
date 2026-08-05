import type { ChunkStat, ReadEvent, UserProfile } from "../types.js";

/** EWMA の平滑化係数 */
export const EWMA_ALPHA = 0.3;
/** automatized 昇格に必要な最低遭遇回数 */
export const PROMOTE_MIN_N = 5;
/** 直近この回数ノーブレーキなら昇格候補 */
export const PROMOTE_CLEAN_RUN = 5;
/** ブレーキの責任配分。現在チャンクから遡って掛ける重み (§4.1) */
export const BLAME_DECAY: readonly number[] = [1.0, 0.5, 0.25];
/** 忘却の半減期 (ms)。14日 */
export const FORGET_HALF_LIFE_MS = 14 * 24 * 60 * 60 * 1000;

/** 個人モデル参照用の正規化キー。小文字化し、数字列を # に潰す。 */
export function chunkKey(text: string): string {
  return text.toLowerCase().replace(/[0-9０-９]+/g, "#").replace(/\s+/g, " ").trim();
}

/**
 * TODO(M1): イベントログから個人モデルを更新する (§4.1)。
 * 層1: ChunkStat の EWMA とラダー昇降格
 * 層2: FeatureWeights のロジスティック回帰による SGD 更新
 * ブレーキの負例クレジットは BLAME_DECAY で過去チャンクへ配分すること。
 */
export function updateProfile(_profile: UserProfile, _events: readonly ReadEvent[]): UserProfile {
  throw new Error("not implemented");
}

/** 未遭遇期間による信頼度の減衰。1.0 = 新鮮、0 に近づくほど忘却。 */
export function retention(stat: ChunkStat, now: number): number {
  const dt = Math.max(0, now - stat.lastSeenAt);
  return Math.pow(0.5, dt / FORGET_HALF_LIFE_MS);
}
