import type { Chunk, TerrainPoint, UserProfile } from "../types.js";

/** 基礎表示時間の下限 (ms)。どんなに慣れてもこれ以下にはしない。 */
export const T_MIN = 180;
/** 1文字/1語あたりの基礎コスト (ms) */
export const T_PER_UNIT = 42;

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
 * TODO(M1): 地形の生成 (design-spec §3.2)。
 *
 *   T0(c) = T_MIN + T_PER_UNIT*len(c) * (1 + Sum_k wk*fk(c))
 *
 * 個人モデルに automatized として記録済みのチャンクは割引(下限 T_MIN)。
 * 出力は移動平均をかける前の生値。平滑化は描画側の責務。
 */
export function buildTerrain(
  _chunks: readonly Chunk[],
  _profile: UserProfile,
  _freq: FrequencyTable,
): TerrainPoint[] {
  throw new Error("not implemented");
}
