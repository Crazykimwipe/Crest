import type { Chunk, UserProfile } from "../types.js";

/**
 * TODO(M1): 境界コスト DP によるチャンク化 (design-spec §2.2 パス3)。
 *
 *   cost = Σ_chunks [ λlen·(len − target)² + λboundary·breakCost(右端) − λformula·formulaBonus ]
 *
 * O(n × maxLen) の DP で最小化する。target は profile.targetChunkLen。
 * automatized なチャンク同士は結合を試す(§4.1 層1)。
 */
export function segment(_text: string, _lang: "ja" | "en", _profile: UserProfile): Chunk[] {
  throw new Error("not implemented");
}
