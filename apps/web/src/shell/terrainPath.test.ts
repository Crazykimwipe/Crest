import { describe, expect, it } from "vitest";
import { buildTerrainGeometry, smooth } from "./terrainPath.js";
import type { ReadEvent, TerrainPoint } from "@crest/engine";

function point(chunkIndex: number, t0: number): TerrainPoint {
  return {
    chunkIndex,
    t0,
    features: { lexical: 0, syntactic: 0, surprisal: 0, information: 0, discourse: 0 },
    hasUnknownWord: false,
  };
}

describe("smooth", () => {
  it("returns an empty array for no values", () => {
    expect(smooth([])).toEqual([]);
  });

  it("averages neighbours and keeps the length", () => {
    const result = smooth([0, 9, 0]);
    expect(result).toHaveLength(3);
    expect(result[1]).toBeCloseTo(3);
  });

  it("handles the edges without reading past the array", () => {
    const result = smooth([4, 4, 4]);
    for (const value of result) expect(value).toBeCloseTo(4);
  });
});

describe("buildTerrainGeometry", () => {
  it("returns empty geometry for empty terrain", () => {
    expect(buildTerrainGeometry([], [], 100, 40)).toEqual({ line: "", area: "", brakes: [] });
  });

  it("maps a heavier chunk to a higher point on screen", () => {
    const terrain = [point(0, 200), point(1, 200), point(2, 900)];
    const geometry = buildTerrainGeometry(terrain, [], 100, 40);
    const ys = geometry.line
      .replace("M", "")
      .split(" L")
      .map((pair) => Number(pair.split(",")[1]));

    // 画面座標では上が小さい値。重いチャンクほど y は小さくなる。
    expect(ys[2]!).toBeLessThan(ys[0]!);
  });

  it("places a brake marker at the braked chunk", () => {
    const terrain = [point(0, 300), point(1, 300), point(2, 300)];
    const events: ReadEvent[] = [{ t: 0, type: "brake", chunkIndex: 2, speed: 1 }];
    const geometry = buildTerrainGeometry(terrain, events, 100, 40);

    expect(geometry.brakes).toHaveLength(1);
    expect(geometry.brakes[0]!.x).toBeCloseTo(100);
  });

  it("ignores brake events outside the terrain range", () => {
    const terrain = [point(0, 300)];
    const events: ReadEvent[] = [{ t: 0, type: "brake", chunkIndex: 99, speed: 1 }];
    expect(buildTerrainGeometry(terrain, events, 100, 40).brakes).toEqual([]);
  });

  it("centres a single-chunk terrain instead of dividing by zero", () => {
    const geometry = buildTerrainGeometry([point(0, 300)], [], 100, 40);
    expect(geometry.line).toContain("50.00");
  });
});
