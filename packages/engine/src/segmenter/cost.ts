/**
 * 境界コスト表 (design-spec §2.2)。低いほど切りやすい。
 * ここを触ったら必ず tools/annotate の一致率テストを回す。
 */
export const BREAK_COST = {
  sentence: 0,
  comma: 1,
  conjunction: 2,
  coordination: 3,
  phrase: 4,
  inner: 9,
  forbidden: Infinity,
} as const;

/** DP の目的関数の係数。ゴールドデータで較正する。 */
export const LAMBDA = {
  /** 目標長からの二乗偏差の重み */
  len: 1.0,
  /** 境界コストの重み */
  boundary: 1.4,
  /** 定型表現を保った場合の報酬 */
  formula: 2.5,
} as const;

/** 節の開始を示す語(この直前は切りやすい)。 */
export const CLAUSE_MARKERS_EN: readonly string[] = [
  "and", "but", "or", "so", "because", "although", "though", "while", "when",
  "if", "unless", "until", "since", "that", "which", "who", "whom", "whose", "where",
];
export const CLAUSE_MARKERS_JA: readonly string[] = [
  "しかし", "だが", "そして", "また", "ただし", "つまり", "なぜなら", "したがって", "一方",
];
