import type { TerrainPoint } from "@crest/engine";
import { buildTerrainGeometry } from "../shell/terrainPath.js";
import type { ReaderChunk } from "./loop.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_WIDTH = 640;
const VIEW_HEIGHT = 48;
const FOCUS_RADIUS = 10;
const FOCUS_SPAN = FOCUS_RADIUS * 2;
const MARKER_START = "translate3d(0%, 0, 0)";
const TRACK_START = "translate3d(0%, 0, 0) scaleX(1)";
const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;
const EMPTY_DIGIT = "";

export interface TerrainStripRenderer {
  initialize(terrain: readonly TerrainPoint[], chunks: readonly ReaderChunk[], reducedMotion: boolean): void;
  render(index: number, progress: number, speed: number): void;
  destroy(): void;
}

function appendDigitSlots(document: Document, root: HTMLElement, count: number): HTMLSpanElement[] {
  const slots: HTMLSpanElement[] = [];
  for (let index = 0; index < count; index += 1) {
    const slot = document.createElement("span");
    slot.className = "reader-terrain-digit";
    root.append(slot);
    slots.push(slot);
  }
  return slots;
}

function appendStaticText(document: Document, root: HTMLElement, text: string): void {
  const span = document.createElement("span");
  span.textContent = text;
  root.append(span);
}

function createTerrainSvg(document: Document, terrain: readonly TerrainPoint[]): SVGSVGElement {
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
  return svg;
}

function markerPositions(length: number): string[] {
  if (length === 0) return [MARKER_START];
  if (length === 1) return ["translate3d(50%, 0, 0)"];
  return Array.from({ length }, (_, index) => {
    const percentage = Number(((index / (length - 1)) * 100).toFixed(4));
    return `translate3d(${percentage}%, 0, 0)`;
  });
}

function focusPositions(length: number): { tracks: string[]; markers: string[] } {
  if (length <= FOCUS_SPAN + 1) {
    return {
      tracks: Array.from({ length: Math.max(1, length) }, () => TRACK_START),
      markers: markerPositions(length),
    };
  }

  const scale = (length - 1) / FOCUS_SPAN;
  const tracks: string[] = [];
  const markers: string[] = [];
  for (let index = 0; index < length; index += 1) {
    const start = Math.max(0, Math.min(length - 1 - FOCUS_SPAN, index - FOCUS_RADIUS));
    const translation = Number((-(start / (length - 1)) * scale * 100).toFixed(4));
    const marker = Number((((index - start) / FOCUS_SPAN) * 100).toFixed(4));
    tracks.push(`translate3d(${translation}%, 0, 0) scaleX(${Number(scale.toFixed(4))})`);
    markers.push(`translate3d(${marker}%, 0, 0)`);
  }
  return { tracks, markers };
}

/** Uses only pre-existing digit strings so the rAF path does not build labels. */
function writeDigits(slots: readonly HTMLSpanElement[], value: number, minimumDigits: number): void {
  let remaining = Math.max(0, Math.trunc(value));
  for (let index = slots.length - 1; index >= 0; index -= 1) {
    const slot = slots[index];
    if (slot === undefined) continue;
    const positionsLeft = slots.length - index;
    const digit = remaining % 10;
    slot.textContent = remaining > 0 || positionsLeft <= minimumDigits ? DIGITS[digit]! : EMPTY_DIGIT;
    remaining = Math.floor(remaining / 10);
  }
}

/** 読書中の地形を一度だけ組み立て、ループ中は現在地の transform だけを更新する。 */
export function createTerrainStripRenderer(root: HTMLElement): TerrainStripRenderer {
  let overviewMarker: HTMLDivElement | null = null;
  let focusTrack: HTMLDivElement | null = null;
  let focusMarker: HTMLDivElement | null = null;
  let progressDigits: readonly HTMLSpanElement[] = [];
  let minuteDigits: readonly HTMLSpanElement[] = [];
  let secondDigits: readonly HTMLSpanElement[] = [];
  let markerTransforms: readonly string[] = [];
  let focusTrackTransforms: readonly string[] = [];
  let focusMarkerTransforms: readonly string[] = [];
  let suffixPlannedMs: readonly number[] = [];
  let plannedMs: readonly number[] = [];
  let lastIndex = -1;
  let lastPercent = -1;
  let lastRemainingSeconds = -1;

  return {
    initialize(
      terrain: readonly TerrainPoint[],
      chunks: readonly ReaderChunk[],
      reducedMotion: boolean,
    ): void {
      const document = root.ownerDocument;
      const overview = document.createElement("div");
      overview.className = "reader-terrain-overview";
      overview.append(createTerrainSvg(document, terrain));

      overviewMarker = document.createElement("div");
      overviewMarker.className = reducedMotion
        ? "reader-terrain-marker reader-terrain-marker--reduced"
        : "reader-terrain-marker";
      markerTransforms = markerPositions(terrain.length);
      overview.append(overviewMarker);

      const overviewLabel = document.createElement("span");
      overviewLabel.className = "reader-terrain-label reader-terrain-label--overview";
      overviewLabel.textContent = "全体";
      overview.append(overviewLabel);

      const focus = document.createElement("div");
      focus.className = "reader-terrain-focus";
      focusTrack = document.createElement("div");
      focusTrack.className = reducedMotion
        ? "reader-terrain-focus-track reader-terrain-focus-track--reduced"
        : "reader-terrain-focus-track";
      focusTrack.append(createTerrainSvg(document, terrain));

      focusMarker = document.createElement("div");
      focusMarker.className = reducedMotion
        ? "reader-terrain-focus-marker reader-terrain-marker--reduced"
        : "reader-terrain-focus-marker";
      const focusTransforms = focusPositions(terrain.length);
      focusTrackTransforms = focusTransforms.tracks;
      focusMarkerTransforms = focusTransforms.markers;
      const focusLabel = document.createElement("span");
      focusLabel.className = "reader-terrain-label reader-terrain-label--focus";
      focusLabel.textContent = "現在地周辺";
      focus.append(focusTrack, focusMarker, focusLabel);

      const status = document.createElement("div");
      status.className = "reader-terrain-status";
      status.setAttribute("role", "status");
      status.setAttribute("aria-live", "off");
      const progressGroup = document.createElement("span");
      progressGroup.className = "reader-terrain-progress";
      appendStaticText(document, progressGroup, "進捗 ");
      progressDigits = appendDigitSlots(document, progressGroup, 3);
      appendStaticText(document, progressGroup, "%");
      const remainingGroup = document.createElement("span");
      remainingGroup.className = "reader-terrain-remaining";
      appendStaticText(document, remainingGroup, "残り ");
      minuteDigits = appendDigitSlots(document, remainingGroup, 3);
      appendStaticText(document, remainingGroup, ":");
      secondDigits = appendDigitSlots(document, remainingGroup, 2);
      status.append(progressGroup, remainingGroup);

      plannedMs = chunks.map((chunk) => chunk.plannedMs);
      const suffix = new Array<number>(plannedMs.length + 1).fill(0);
      for (let index = plannedMs.length - 1; index >= 0; index -= 1) {
        suffix[index] = (suffix[index + 1] ?? 0) + (plannedMs[index] ?? 0);
      }
      suffixPlannedMs = suffix;
      lastIndex = -1;
      lastPercent = -1;
      lastRemainingSeconds = -1;
      root.replaceChildren(overview, focus, status);
    },

    render(index: number, progress: number, speed: number): void {
      if (overviewMarker === null || focusTrack === null || focusMarker === null) return;
      const boundedIndex = Math.max(0, Math.min(markerTransforms.length - 1, index));
      if (boundedIndex !== lastIndex) {
        lastIndex = boundedIndex;
        overviewMarker.style.transform = markerTransforms[boundedIndex] ?? MARKER_START;
        focusTrack.style.transform = focusTrackTransforms[boundedIndex] ?? TRACK_START;
        focusMarker.style.transform = focusMarkerTransforms[boundedIndex] ?? MARKER_START;
      }

      const chunkCount = plannedMs.length;
      const boundedProgress = Math.max(0, Math.min(1, progress));
      const overallProgress = chunkCount === 0
        ? 1
        : Math.max(0, Math.min(1, (boundedIndex + boundedProgress) / chunkCount));
      const percent = Math.floor(overallProgress * 100);
      if (percent !== lastPercent) {
        lastPercent = percent;
        writeDigits(progressDigits, percent, 1);
      }

      const currentPlannedMs = plannedMs[boundedIndex] ?? 0;
      const laterPlannedMs = suffixPlannedMs[boundedIndex + 1] ?? 0;
      const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1;
      const remainingSeconds = Math.min(
        999 * 60 + 59,
        Math.max(0, Math.ceil((currentPlannedMs * (1 - boundedProgress) + laterPlannedMs) / safeSpeed / 1000)),
      );
      if (remainingSeconds !== lastRemainingSeconds) {
        lastRemainingSeconds = remainingSeconds;
        writeDigits(minuteDigits, Math.floor(remainingSeconds / 60), 1);
        writeDigits(secondDigits, remainingSeconds % 60, 2);
      }
    },

    destroy(): void {
      root.replaceChildren();
      overviewMarker = null;
      focusTrack = null;
      focusMarker = null;
      progressDigits = [];
      minuteDigits = [];
      secondDigits = [];
      markerTransforms = [];
      focusTrackTransforms = [];
      focusMarkerTransforms = [];
      suffixPlannedMs = [];
      plannedMs = [];
      lastIndex = -1;
      lastPercent = -1;
      lastRemainingSeconds = -1;
    },
  };
}
