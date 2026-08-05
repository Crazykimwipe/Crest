/** 分割の最小単位。日本語は擬似文節、英語は語+接着した機能語。 */
export interface Atom {
  text: string;
  /** 元テキスト内の開始位置 */
  start: number;
  /** この atom の右側で切る際のコスト。低いほど切りやすい。Infinity は切断禁止。 */
  breakCost: number;
  kind: "content" | "function" | "punct";
}

/** 表示の1単位。 */
export interface Chunk {
  text: string;
  start: number;
  atoms: readonly Atom[];
  /** 正規化キー。個人モデルの参照に使う(小文字化・数字を # に置換) */
  key: string;
  /** チャンク右端の境界コスト。節末判定などに使う */
  rightBreakCost: number;
}

/** 地形の高さを決める特徴量。すべて 0..1 に正規化。 */
export interface ChunkFeatures {
  /** 内容語の最低 Zipf 頻度に基づく語彙コスト */
  lexical: number;
  /** 節の深さ・節末フラグ・内容語密度 */
  syntactic: number;
  /** 隣接ペアの結合強度の低さ(サプライザル代理) */
  surprisal: number;
  /** 数値・否定・逆接・単位を含むか */
  information: number;
  /** 文書内初出・話題転換 */
  discourse: number;
}

/** 地形の1点 = そのチャンクの予測処理時間(ms) */
export interface TerrainPoint {
  chunkIndex: number;
  /** 予測処理時間 (ms) */
  t0: number;
  features: ChunkFeatures;
  /** 未知語スパイクの目印 */
  hasUnknownWord: boolean;
}

export type LadderState = "new" | "seen" | "stable" | "automatized";

export interface ChunkStat {
  key: string;
  /** 実際に必要だった表示時間の EWMA (ms) */
  ewmaTime: number;
  /** 遭遇回数 */
  n: number;
  /** 最後にブレーキされた遭遇番号。未ブレーキは -1 */
  lastBrakeAt: number;
  /** 最終遭遇時刻 (epoch ms)。忘却の計算に使う */
  lastSeenAt: number;
  state: LadderState;
}

/** 特徴量の重み。オンライン学習で更新される。 */
export interface FeatureWeights {
  lexical: number;
  syntactic: number;
  surprisal: number;
  information: number;
  discourse: number;
}

export interface UserProfile {
  /** 巡航速度の基準 (WPM 相当。日本語は文字/分に換算) */
  baseSpeed: number;
  /** 目標チャンク長(文字数 or 語数)。習熟で伸びる */
  targetChunkLen: number;
  weights: FeatureWeights;
  /** チャンクキー -> 統計 */
  stats: Record<string, ChunkStat>;
}

export type ReadEvent =
  | { t: number; type: "session_start"; textId: string; speed: number }
  | { t: number; type: "chunk_shown"; chunkIndex: number; plannedMs: number; speed: number }
  | { t: number; type: "brake"; chunkIndex: number; speed: number }
  | { t: number; type: "hold_start"; chunkIndex: number }
  | { t: number; type: "hold_end"; chunkIndex: number }
  | { t: number; type: "accel_step"; speed: number }
  | { t: number; type: "session_end"; chunkIndex: number };

export interface Locale {
  lang: "ja" | "en";
}
