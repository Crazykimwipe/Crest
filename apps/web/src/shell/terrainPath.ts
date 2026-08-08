import type { ReadEvent, TerrainPoint } from "@crest/engine";

export interface TerrainGeometry {
  /** 稜線(折れ線)。地形の高さ = 予測処理時間。 */
  line: string;
  /** 稜線の下を塗るための閉じたパス。 */
  area: string;
  /** ブレーキが起きたチャンクの座標。予測と実測のズレを見るための印。 */
  brakes: { x: number; y: number }[];
}

const SMOOTHING_WINDOW = 3;

/** 生の t0 は隣り合うチャンクで跳ねるため、移動平均で稜線にする(design-spec §3.3)。 */
export function smooth(values: readonly number[], window = SMOOTHING_WINDOW): number[] {
  if (values.length === 0) return [];
  const half = Math.floor(window / 2);
  return values.map((_, index) => {
    let sum = 0;
    let count = 0;
    for (let offset = -half; offset <= half; offset += 1) {
      const value = values[index + offset];
      if (value !== undefined) {
        sum += value;
        count += 1;
      }
    }
    return count === 0 ? 0 : sum / count;
  });
}

/**
 * 地形を SVG パスに変換する。描画は viewBox 0 0 width height の座標系で行う。
 * 高さが大きいほど「重い」ので、y は上下反転させる。
 */
export function buildTerrainGeometry(
  terrain: readonly TerrainPoint[],
  events: readonly ReadEvent[],
  width: number,
  height: number,
): TerrainGeometry {
  if (terrain.length === 0) {
    return { line: "", area: "", brakes: [] };
  }

  const smoothed = smooth(terrain.map((point) => point.t0));
  const max = Math.max(...smoothed);
  const min = Math.min(...smoothed);
  const span = max - min;
  const padding = 4;
  const usable = Math.max(1, height - padding * 2);

  const xAt = (index: number): number =>
    terrain.length === 1 ? width / 2 : (index / (terrain.length - 1)) * width;
  const yAt = (value: number): number => {
    const normalized = span === 0 ? 0.5 : (value - min) / span;
    return padding + (1 - normalized) * usable;
  };

  const points = smoothed.map((value, index) => `${xAt(index).toFixed(2)},${yAt(value).toFixed(2)}`);
  const line = `M${points.join(" L")}`;
  const area = `M0,${height} L${points.join(" L")} L${width},${height} Z`;

  const brakes: { x: number; y: number }[] = [];
  for (const event of events) {
    if (event.type !== "brake") continue;
    const value = smoothed[event.chunkIndex];
    if (value === undefined) continue;
    brakes.push({ x: xAt(event.chunkIndex), y: yAt(value) });
  }

  return { line, area, brakes };
}
