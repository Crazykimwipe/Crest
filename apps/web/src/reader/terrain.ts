import type { TerrainPoint } from "@crest/engine";
import { buildTerrainGeometry } from "../shell/terrainPath.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_WIDTH = 640;
const VIEW_HEIGHT = 48;
const MARKER_START = "translate3d(0%, 0, 0)";

export interface TerrainStripRenderer {
  initialize(terrain: readonly TerrainPoint[], reducedMotion: boolean): void;
  render(index: number): void;
  destroy(): void;
}

/** 読書中の地形を一度だけ組み立て、ループ中は現在地の transform だけを更新する。 */
export function createTerrainStripRenderer(root: HTMLElement): TerrainStripRenderer {
  let marker: HTMLDivElement | null = null;
  let markerTransforms: readonly string[] = [];
  let lastIndex = -1;

  return {
    initialize(terrain: readonly TerrainPoint[], reducedMotion: boolean): void {
      const document = root.ownerDocument;
      const geometry = buildTerrainGeometry(terrain, [], VIEW_WIDTH, VIEW_HEIGHT);
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("class", "reader-terrain-svg");
      svg.setAttribute("viewBox", `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`);
      svg.setAttribute("preserveAspectRatio", "none");
      svg.setAttribute("aria-hidden", "true");

      const area = document.createElementNS(SVG_NS, "path");
      area.setAttribute("class", "reader-terrain-area");
      area.setAttribute("d", geometry.area);
      const line = document.createElementNS(SVG_NS, "path");
      line.setAttribute("class", "reader-terrain-line");
      line.setAttribute("d", geometry.line);
      svg.append(area, line);

      marker = document.createElement("div");
      marker.className = reducedMotion
        ? "reader-terrain-marker reader-terrain-marker--reduced"
        : "reader-terrain-marker";
      markerTransforms = terrain.length === 0
        ? [MARKER_START]
        : terrain.length === 1
          ? ["translate3d(50%, 0, 0)"]
          : terrain.map((_, index) => {
            const percentage = Number(((index / (terrain.length - 1)) * 100).toFixed(4));
            return `translate3d(${percentage}%, 0, 0)`;
          });
      lastIndex = -1;
      root.replaceChildren(svg, marker);
    },

    render(index: number): void {
      if (marker === null || index === lastIndex) return;
      lastIndex = index;
      const boundedIndex = Math.max(0, Math.min(markerTransforms.length - 1, index));
      marker.style.transform = markerTransforms[boundedIndex] ?? MARKER_START;
    },

    destroy(): void {
      root.replaceChildren();
      marker = null;
      markerTransforms = [];
      lastIndex = -1;
    },
  };
}
