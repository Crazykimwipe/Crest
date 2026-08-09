import type { TerrainPoint } from "@crest/engine";
import { buildTerrainGeometry } from "../shell/terrainPath.js";
import type { ReaderChunk, ReaderState } from "./loop.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_WIDTH = 640;
const VIEW_HEIGHT = 80;
const CURRENT_POSITION = 0.3;
const VISIBLE_CHUNKS = 22;
const TRACK_START = "translate3d(0%, 0, 0)";
const VISIBLE = "1";
const HIDDEN = "0";
const CURRENT_REST = "translate3d(0, 0, 0)";
const BRAKE_MARKER_TRANSFORMS = [
  "translate3d(-8px, 0, 0)",
  "translate3d(-5px, 0, 0)",
  "translate3d(1px, 0, 0)",
  "translate3d(-1px, 0, 0)",
  "translate3d(0.5px, 0, 0)",
  CURRENT_REST,
] as const;
const DIGIT_TRANSFORMS = [
  "translate3d(0, 0em, 0)",
  "translate3d(0, -1em, 0)",
  "translate3d(0, -2em, 0)",
  "translate3d(0, -3em, 0)",
  "translate3d(0, -4em, 0)",
  "translate3d(0, -5em, 0)",
  "translate3d(0, -6em, 0)",
  "translate3d(0, -7em, 0)",
  "translate3d(0, -8em, 0)",
  "translate3d(0, -9em, 0)",
] as const;
const DIGITS = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"] as const;

interface DigitSlot {
  slot: HTMLSpanElement;
  reel: HTMLSpanElement;
}

export interface TerrainStripRenderer {
  initialize(terrain: readonly TerrainPoint[], chunks: readonly ReaderChunk[], reducedMotion: boolean): void;
  render(index: number, progress: number, speed: number, state: ReaderState): void;
  destroy(): void;
}

function appendStaticText(document: Document, root: HTMLElement, text: string): void {
  const span = document.createElement("span");
  span.textContent = text;
  root.append(span);
}

function appendDigitSlots(document: Document, root: HTMLElement, count: number): DigitSlot[] {
  const slots: DigitSlot[] = [];
  for (let index = 0; index < count; index += 1) {
    const slot = document.createElement("span");
    slot.className = "reader-terrain-digit";
    const reel = document.createElement("span");
    reel.className = "reader-terrain-digit-reel";
    reel.setAttribute("aria-hidden", "true");
    for (const digit of DIGITS) {
      const value = document.createElement("span");
      value.textContent = digit;
      reel.append(value);
    }
    slot.append(reel);
    root.append(slot);
    slots.push({ slot, reel });
  }
  return slots;
}

function heavyChunkIndexes(terrain: readonly TerrainPoint[]): Set<number> {
  if (terrain.length === 0) return new Set();
  const count = Math.max(1, Math.ceil(terrain.length * 0.25));
  const ranked = terrain
    .map((point, index) => ({ index, t0: point.t0 }))
    .sort((left, right) => right.t0 - left.t0 || left.index - right.index)
    .slice(0, count);
  return new Set(ranked.map(({ index }) => index));
}

function ridgeCoordinates(line: string): { x: string; y: string }[] {
  if (line === "") return [];
  return line.slice(1).split(" L").map((pair) => {
    const [x = "0", y = "0"] = pair.split(",");
    return { x, y };
  });
}

function createTerrainSvg(
  document: Document,
  terrain: readonly TerrainPoint[],
  layer: "completed" | "outline",
): SVGSVGElement {
  const geometry = buildTerrainGeometry(terrain, [], VIEW_WIDTH, VIEW_HEIGHT);
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "reader-terrain-svg");
  svg.setAttribute("viewBox", `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");

  if (layer === "completed") {
    const area = document.createElementNS(SVG_NS, "path");
    area.setAttribute("class", "reader-terrain-area");
    area.setAttribute("d", geometry.area);
    svg.append(area);
    return svg;
  }

  const line = document.createElementNS(SVG_NS, "path");
  line.setAttribute("class", "reader-terrain-line");
  line.setAttribute("d", geometry.line);
  svg.append(line);

  const coordinates = ridgeCoordinates(geometry.line);
  for (const index of heavyChunkIndexes(terrain)) {
    const coordinate = coordinates[index];
    if (coordinate === undefined) continue;
    const peak = document.createElementNS(SVG_NS, "circle");
    peak.setAttribute("class", "reader-terrain-peak");
    peak.setAttribute("cx", coordinate.x);
    peak.setAttribute("cy", String(Math.max(2.5, Number(coordinate.y) - 3)));
    peak.setAttribute("r", "2.5");
    svg.append(peak);
  }
  return svg;
}

function markerTransforms(length: number): string[] {
  if (length === 0) return [TRACK_START];
  if (length === 1) return ["translate3d(50%, 0, 0)"];
  const transforms: string[] = [];
  for (let index = 0; index < length; index += 1) {
    const percentage = Number(((index / (length - 1)) * 100).toFixed(4));
    transforms.push(`translate3d(${percentage}%, 0, 0)`);
  }
  return transforms;
}

function movingTrackGeometry(length: number): { width: string; transforms: string[] } {
  const scale = length <= 1 ? 1 : Math.max(1, (length - 1) / (VISIBLE_CHUNKS - 1));
  const width = `${Number((scale * 100).toFixed(4))}%`;
  if (length === 0) return { width, transforms: [TRACK_START] };
  if (length === 1) return { width, transforms: ["translate3d(-20%, 0, 0)"] };

  const anchor = (CURRENT_POSITION / scale) * 100;
  const transforms: string[] = [];
  for (let index = 0; index < length; index += 1) {
    const translation = Number((anchor - (index / (length - 1)) * 100).toFixed(4));
    transforms.push(`translate3d(${translation}%, 0, 0)`);
  }
  return { width, transforms };
}

/** The digit glyphs are fixed; the rAF path changes only reel transform and slot opacity. */
function writeDigits(slots: readonly DigitSlot[], value: number, minimumDigits: number): void {
  let remaining = Math.max(0, Math.trunc(value));
  for (let index = slots.length - 1; index >= 0; index -= 1) {
    const item = slots[index];
    if (item === undefined) continue;
    const positionsLeft = slots.length - index;
    const digit = remaining % 10;
    item.reel.style.transform = DIGIT_TRANSFORMS[digit] ?? DIGIT_TRANSFORMS[0];
    item.slot.style.opacity = remaining > 0 || positionsLeft <= minimumDigits ? VISIBLE : HIDDEN;
    remaining = Math.floor(remaining / 10);
  }
}

/** Builds the whole ridge once; the reading loop changes only transform and opacity. */
export function createTerrainStripRenderer(root: HTMLElement): TerrainStripRenderer {
  let completedTrack: HTMLDivElement | null = null;
  let outlineTrack: HTMLDivElement | null = null;
  let futureCover: HTMLDivElement | null = null;
  let currentMarker: HTMLDivElement | null = null;
  let minuteDigits: readonly DigitSlot[] = [];
  let secondDigits: readonly DigitSlot[] = [];
  let speedWholeDigits: readonly DigitSlot[] = [];
  let speedFractionDigits: readonly DigitSlot[] = [];
  let progressDigits: readonly DigitSlot[] = [];
  let trackTransforms: readonly string[] = [];
  let currentTransforms: readonly string[] = [];
  let suffixPlannedMs: readonly number[] = [];
  let plannedMs: readonly number[] = [];
  let terrainLength = 0;
  let reduced = false;
  let brakeFrame = 0;
  let lastState: ReaderState = "idle";
  let lastIndex = -1;
  let lastRemainingSeconds = -1;
  let lastSpeedHundredths = -1;
  let lastProgressPercent = -1;

  return {
    initialize(
      terrain: readonly TerrainPoint[],
      chunks: readonly ReaderChunk[],
      reducedMotion: boolean,
    ): void {
      const document = root.ownerDocument;
      reduced = reducedMotion;
      brakeFrame = 0;
      lastState = "idle";
      const viewport = document.createElement("div");
      viewport.className = "reader-terrain-viewport";
      const moving = movingTrackGeometry(terrain.length);

      completedTrack = document.createElement("div");
      completedTrack.className = reducedMotion
        ? "reader-terrain-track reader-terrain-track--completed reader-terrain-track--reduced"
        : "reader-terrain-track reader-terrain-track--completed";
      completedTrack.style.width = reducedMotion ? "100%" : moving.width;
      completedTrack.append(createTerrainSvg(document, terrain, "completed"));

      futureCover = document.createElement("div");
      futureCover.className = reducedMotion
        ? "reader-terrain-future-cover reader-terrain-future-cover--reduced"
        : "reader-terrain-future-cover";

      outlineTrack = document.createElement("div");
      outlineTrack.className = reducedMotion
        ? "reader-terrain-track reader-terrain-track--outline reader-terrain-track--reduced"
        : "reader-terrain-track reader-terrain-track--outline";
      outlineTrack.style.width = reducedMotion ? "100%" : moving.width;
      outlineTrack.append(createTerrainSvg(document, terrain, "outline"));

      currentMarker = document.createElement("div");
      currentMarker.className = reducedMotion
        ? "reader-terrain-current reader-terrain-current--reduced"
        : "reader-terrain-current";
      appendStaticText(document, currentMarker, "いま");

      const terrainLabel = document.createElement("span");
      terrainLabel.className = "reader-terrain-label";
      terrainLabel.textContent = "山が高いほど表示を長くします";

      trackTransforms = moving.transforms;
      currentTransforms = markerTransforms(terrain.length);
      viewport.append(completedTrack, futureCover, outlineTrack, currentMarker, terrainLabel);

      const status = document.createElement("div");
      status.className = "reader-terrain-status";
      // リールの字形は毎フレーム transform だけで動かす視覚計器。
      // 支援技術向けの値は React 側が明示操作時だけ live region へ渡す。
      status.setAttribute("aria-hidden", "true");
      const speedStatus = document.createElement("span");
      speedStatus.className = "reader-terrain-speed";
      appendStaticText(document, speedStatus, "いまの速さ ");
      speedWholeDigits = appendDigitSlots(document, speedStatus, 1);
      appendStaticText(document, speedStatus, ".");
      speedFractionDigits = appendDigitSlots(document, speedStatus, 2);
      appendStaticText(document, speedStatus, "×");
      const remainingStatus = document.createElement("span");
      remainingStatus.className = "reader-terrain-remaining";
      appendStaticText(document, remainingStatus, "あと ");
      minuteDigits = appendDigitSlots(document, remainingStatus, 3);
      appendStaticText(document, remainingStatus, ":");
      secondDigits = appendDigitSlots(document, remainingStatus, 2);
      const progressStatus = document.createElement("span");
      progressStatus.className = "reader-terrain-progress";
      appendStaticText(document, progressStatus, "進み具合 ");
      progressDigits = appendDigitSlots(document, progressStatus, 3);
      appendStaticText(document, progressStatus, "%");
      status.append(speedStatus, remainingStatus, progressStatus);

      plannedMs = chunks.map((chunk) => chunk.plannedMs);
      terrainLength = terrain.length;
      const suffix = new Array<number>(plannedMs.length + 1).fill(0);
      for (let index = plannedMs.length - 1; index >= 0; index -= 1) {
        suffix[index] = (suffix[index + 1] ?? 0) + (plannedMs[index] ?? 0);
      }
      suffixPlannedMs = suffix;
      lastIndex = -1;
      lastRemainingSeconds = -1;
      lastSpeedHundredths = -1;
      lastProgressPercent = -1;
      root.replaceChildren(viewport, status);
    },

    render(index: number, progress: number, speed: number, state: ReaderState): void {
      if (completedTrack === null || outlineTrack === null || futureCover === null || currentMarker === null) return;
      const boundedIndex = Math.max(0, Math.min(trackTransforms.length - 1, index));
      if (boundedIndex !== lastIndex) {
        lastIndex = boundedIndex;
        if (reduced) {
          const current = currentTransforms[boundedIndex] ?? TRACK_START;
          futureCover.style.transform = current;
          currentMarker.style.transform = current;
        } else {
          const track = trackTransforms[boundedIndex] ?? TRACK_START;
          completedTrack.style.transform = track;
          outlineTrack.style.transform = track;
        }
      }
      if (!reduced) {
        if (state === "braked") {
          brakeFrame = lastState === "braked"
            ? Math.min(BRAKE_MARKER_TRANSFORMS.length - 1, brakeFrame + 1)
            : 0;
        } else {
          brakeFrame = BRAKE_MARKER_TRANSFORMS.length - 1;
        }
        currentMarker.style.transform = BRAKE_MARKER_TRANSFORMS[brakeFrame]!;
      }
      lastState = state;

      const boundedProgress = Math.max(0, Math.min(1, progress));
      const progressPercent = terrainLength === 0
        ? 0
        : Math.min(100, Math.max(0, Math.round(((index + boundedProgress) / terrainLength) * 100)));
      if (progressPercent !== lastProgressPercent) {
        lastProgressPercent = progressPercent;
        writeDigits(progressDigits, progressPercent, 1);
      }
      const currentPlannedMs = plannedMs[boundedIndex] ?? 0;
      const laterPlannedMs = suffixPlannedMs[boundedIndex + 1] ?? 0;
      const safeSpeed = Number.isFinite(speed) && speed > 0 ? speed : 1;
      const speedHundredths = Math.min(999, Math.max(0, Math.round(safeSpeed * 100)));
      if (speedHundredths !== lastSpeedHundredths) {
        lastSpeedHundredths = speedHundredths;
        writeDigits(speedWholeDigits, Math.floor(speedHundredths / 100), 1);
        writeDigits(speedFractionDigits, speedHundredths % 100, 2);
      }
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
      completedTrack = null;
      outlineTrack = null;
      futureCover = null;
      currentMarker = null;
      minuteDigits = [];
      secondDigits = [];
      speedWholeDigits = [];
      speedFractionDigits = [];
      progressDigits = [];
      trackTransforms = [];
      currentTransforms = [];
      suffixPlannedMs = [];
      plannedMs = [];
      terrainLength = 0;
      reduced = false;
      brakeFrame = 0;
      lastState = "idle";
      lastIndex = -1;
      lastRemainingSeconds = -1;
      lastSpeedHundredths = -1;
      lastProgressPercent = -1;
    },
  };
}
