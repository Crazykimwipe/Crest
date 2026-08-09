import { describe, expect, it } from "vitest";
import { STAIRCASE } from "@crest/engine";
import { createLanguageFrequencyTable } from "../frequency/table.js";
import { baseSpeedToCruiseMultiplier } from "../profile/cruise.js";
import { createDefaultProfile } from "../profile/defaultProfile.js";
import { SAMPLE_TEXTS } from "../shell/sampleText.js";
import { createReaderLoop } from "./loop.js";
import { prepareReaderChunks } from "./toReaderChunks.js";
import type {
  ReaderChunk,
  ReaderFrameCallback,
  ReaderFrameDriver,
  ReaderRenderer,
  ReaderState,
} from "./loop.js";

class ManualFrames implements ReaderFrameDriver {
  callback: ReaderFrameCallback | null = null;
  requests = 0;
  cancellations = 0;

  request(callback: ReaderFrameCallback): number {
    this.callback = callback;
    this.requests += 1;
    return this.requests;
  }

  cancel(): void {
    this.callback = null;
    this.cancellations += 1;
  }

  fire(now: number): void {
    const callback = this.callback;
    this.callback = null;
    callback?.(now);
  }
}

class RecordingRenderer implements ReaderRenderer {
  initialized: { chunks: readonly ReaderChunk[]; lang: "en" | "ja"; reducedMotion: boolean } | null = null;
  frames: Array<{ index: number; progress: number; state: ReaderState; speed: number }> = [];
  destroyed = false;

  initialize(chunks: readonly ReaderChunk[], lang: "en" | "ja", reducedMotion: boolean): void {
    this.initialized = { chunks, lang, reducedMotion };
  }

  render(index: number, progress: number, state: ReaderState, speed: number): void {
    this.frames.push({ index, progress, state, speed });
  }

  destroy(): void {
    this.destroyed = true;
  }
}

const english: readonly ReaderChunk[] = [
  { text: "Read the", plannedMs: 90, startsClause: true },
  { text: "model", plannedMs: 90 },
  { text: "at the edge", plannedMs: 90, startsClause: true },
  { text: "of comfort.", plannedMs: 90 },
];

describe("createReaderLoop", () => {
  it("starts at 90% of the restored previous cruise multiplier", () => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const loop = createReaderLoop({
      textId: "restored-cruise",
      lang: "en",
      chunks: english,
      startSpeed: 1.4,
      calibrationChunks: 1,
      reducedMotion: false,
    }, renderer, frames);

    loop.start(0);

    expect(loop.speed).toBeCloseTo(1.26);
    expect(loop.events[0]).toEqual({ t: 0, type: "session_start", textId: "restored-cruise", speed: 1.26 });
  });

  it("starts a new japanese reader fast enough to make the first screen immediately legible", () => {
    const profile = createDefaultProfile("ja");
    const chunks = prepareReaderChunks(
      SAMPLE_TEXTS.ja,
      "ja",
      profile,
      createLanguageFrequencyTable("ja"),
    );
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const loop = createReaderLoop({
      textId: "japanese-cold-start",
      lang: "ja",
      chunks,
      startSpeed: baseSpeedToCruiseMultiplier(profile.baseSpeed),
      reducedMotion: false,
    }, renderer, frames);

    loop.start(0);

    const startingDurations = chunks.map((chunk) => chunk.plannedMs / loop.speed);
    const sortedDurations = [...startingDurations].sort((left, right) => left - right);
    const p90 = sortedDurations[Math.ceil(sortedDurations.length * 0.9) - 1];
    expect(loop.speed).toBeCloseTo(2.16);
    expect(startingDurations.slice(0, 5).reduce((sum, duration) => sum + duration, 0)).toBeLessThan(2500);
    expect(p90).toBeLessThan(920);
  });

  it("runs idle → calibrating → cruise ⇄ braked → held → finished and records each action", () => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const loop = createReaderLoop({
      textId: "english-demo",
      lang: "en",
      chunks: english,
      startSpeed: 1,
      calibrationChunks: 3,
      reducedMotion: false,
    }, renderer, frames);

    expect(loop.state).toBe("idle");
    expect(renderer.initialized).toEqual({ chunks: english, lang: "en", reducedMotion: false });

    loop.start(0);
    expect(loop.state).toBe("calibrating");
    expect(loop.index).toBe(0);

    frames.fire(100);
    expect(loop.state).toBe("calibrating");
    expect(loop.index).toBe(1);

    frames.fire(200);
    expect(loop.state).toBe("cruise");
    expect(loop.index).toBe(2);

    loop.brake(210);
    expect(loop.state).toBe("braked");

    frames.fire(314);
    expect(loop.state).toBe("cruise");
    expect(loop.index).toBe(3);

    loop.hold(320);
    expect(loop.state).toBe("held");
    loop.resume(700);
    expect(loop.state).toBe("cruise");
    expect(loop.index).toBe(2);

    frames.fire(840);
    frames.fire(980);
    expect(loop.state).toBe("finished");

    expect(loop.events.map((event) => event.type)).toEqual([
      "session_start",
      "chunk_shown",
      "chunk_shown",
      "chunk_shown",
      "brake",
      "chunk_shown",
      "hold_start",
      "hold_end",
      "chunk_shown",
      "chunk_shown",
      "session_end",
    ]);
    expect(loop.events.at(-1)).toEqual({ t: 980, type: "session_end", chunkIndex: 3 });
  });

  it("uses only injected frame timestamps and the fast staircase before a brake", () => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const loop = createReaderLoop({
      textId: "clock-test",
      lang: "en",
      chunks: [{ text: "A deliberately long chunk", plannedMs: 20_000, startsClause: true }],
      startSpeed: 1,
      calibrationChunks: 1,
      reducedMotion: false,
    }, renderer, frames);

    loop.start(50_000);
    expect(loop.speed).toBeCloseTo(0.9);
    expect(frames.requests).toBe(1);
    expect(loop.events).toHaveLength(2);

    frames.fire(50_000 + STAIRCASE.fastAccelIntervalMs - 1);
    expect(loop.events.map((event) => event.type)).not.toContain("accel_step");
    frames.fire(50_000 + STAIRCASE.fastAccelIntervalMs);

    expect(loop.speed).toBeCloseTo(0.9 * STAIRCASE.fastAccelStep);
    expect(loop.events.at(-1)).toEqual({
      t: 50_000 + STAIRCASE.fastAccelIntervalMs,
      type: "accel_step",
      speed: loop.speed,
    });
  });

  it("uses the normal staircase after the first brake", () => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const loop = createReaderLoop({
      textId: "post-brake-clock",
      lang: "en",
      chunks: [
        { text: "A short brake chunk", plannedMs: 1000, startsClause: true },
        { text: "A deliberately long chunk", plannedMs: 30_000 },
      ],
      startSpeed: 1,
      calibrationChunks: 1,
      reducedMotion: false,
    }, renderer, frames);

    loop.start(0);
    loop.brake(100);
    const brakedSpeed = loop.speed;
    frames.fire(100 + STAIRCASE.fastAccelIntervalMs);
    expect(loop.speed).toBeCloseTo(brakedSpeed);
    frames.fire(100 + STAIRCASE.accelIntervalMs);

    expect(loop.speed).toBeCloseTo(brakedSpeed * STAIRCASE.accelStep);
    expect(loop.events.at(-1)).toEqual({
      t: 100 + STAIRCASE.accelIntervalMs,
      type: "accel_step",
      speed: loop.speed,
    });
  });

  it("replaces a provisional swipe brake with one explicit acceleration", () => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const loop = createReaderLoop({
      textId: "swipe-acceleration",
      lang: "en",
      chunks: [{ text: "A deliberately long chunk", plannedMs: 30_000, startsClause: true }],
      startSpeed: 1,
      calibrationChunks: 1,
      reducedMotion: false,
    }, renderer, frames);

    loop.start(0);
    const prePressSpeed = loop.speed;
    loop.brake(10);
    loop.swipeAccelerate(80);

    expect(loop.speed).toBeCloseTo(prePressSpeed * STAIRCASE.explicitAccelStep);
    expect(loop.events.map((event) => event.type)).toEqual([
      "session_start",
      "chunk_shown",
      "accel_step",
    ]);
    expect(loop.events.at(-1)).toEqual({ t: 80, type: "accel_step", speed: loop.speed });

    frames.fire(80 + STAIRCASE.fastAccelIntervalMs);
    expect(loop.speed).toBeCloseTo(prePressSpeed * STAIRCASE.explicitAccelStep * STAIRCASE.fastAccelStep);
  });

  it("makes each explicit keyboard acceleration visibly larger than an automatic step", () => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const loop = createReaderLoop({
      textId: "explicit-acceleration",
      lang: "ja",
      chunks: [{ text: "速度を確かめる", plannedMs: 30_000, startsClause: true }],
      startSpeed: 1,
      calibrationChunks: 1,
      reducedMotion: false,
    }, renderer, frames);

    loop.start(0);
    const startingSpeed = loop.speed;
    loop.accelerate(100);

    expect(STAIRCASE.explicitAccelStep).toBeGreaterThan(STAIRCASE.fastAccelStep);
    expect(loop.speed).toBeCloseTo(startingSpeed * STAIRCASE.explicitAccelStep);
  });

  it("applies holdStep to the pre-press speed instead of stacking brakeStep", () => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const loop = createReaderLoop({
      textId: "hold-speed",
      lang: "en",
      chunks: english,
      startSpeed: 1,
      calibrationChunks: 1,
      reducedMotion: false,
    }, renderer, frames);

    loop.start(0);
    const prePressSpeed = loop.speed;
    loop.brake(10);
    loop.hold(360);
    loop.resume(500);

    expect(loop.speed).toBeCloseTo(prePressSpeed * STAIRCASE.holdStep);
    expect(loop.events.slice(-4).map((event) => event.type)).toEqual([
      "brake",
      "hold_start",
      "hold_end",
      "chunk_shown",
    ]);
    expect(loop.events.at(-1)).toMatchObject({ type: "chunk_shown", speed: loop.speed });
  });

  it("suppresses automatic acceleration through three warmup chunks after hold resume", () => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const chunks: readonly ReaderChunk[] = [
      { text: "Warm", plannedMs: 90, startsClause: true },
      { text: "up", plannedMs: 90 },
      { text: "before accelerating", plannedMs: 20_000 },
      { text: "afterward", plannedMs: 20_000 },
    ];
    const loop = createReaderLoop({
      textId: "hold-warmup",
      lang: "en",
      chunks,
      startSpeed: 1,
      calibrationChunks: 1,
      reducedMotion: false,
    }, renderer, frames);

    loop.start(0);
    loop.brake(10);
    loop.hold(360);
    loop.resume(500);
    const resumedSpeed = loop.speed;

    frames.fire(9_000);
    expect(loop.index).toBe(1);
    expect(loop.events.filter((event) => event.type === "accel_step")).toHaveLength(0);
    frames.fire(18_000);
    expect(loop.index).toBe(2);
    expect(loop.events.filter((event) => event.type === "accel_step")).toHaveLength(0);
    frames.fire(25_999);
    expect(loop.speed).toBeCloseTo(resumedSpeed);
    frames.fire(26_000);

    expect(loop.speed).toBeCloseTo(resumedSpeed * STAIRCASE.accelStep);
    expect(loop.events.at(-1)).toEqual({ t: 26_000, type: "accel_step", speed: loop.speed });
  });

  it.each([
    ["ja", "理解できる速さで読む"],
    ["ja", "PWAを使う"],
  ] as const)("renders explicit %s content without inferring language: %s", (lang, text) => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const chunks = [{ text, plannedMs: 100, startsClause: true }] as const;
    const loop = createReaderLoop({
      textId: text,
      lang,
      chunks,
      startSpeed: 1,
      calibrationChunks: 1,
      reducedMotion: true,
    }, renderer, frames);

    loop.start(0);

    expect(renderer.initialized).toEqual({ chunks, lang, reducedMotion: true });
    expect(renderer.frames[0]).toEqual({ index: 0, progress: 0, state: "cruise", speed: 0.9 });
  });

  it("does not schedule frames while held and cleans up its injected collaborators", () => {
    const frames = new ManualFrames();
    const renderer = new RecordingRenderer();
    const loop = createReaderLoop({
      textId: "cleanup",
      lang: "en",
      chunks: english,
      startSpeed: 1,
      reducedMotion: false,
    }, renderer, frames);

    loop.start(0);
    loop.hold(10);
    const requestCount = frames.requests;
    frames.fire(20);
    expect(frames.requests).toBe(requestCount);

    loop.destroy();
    expect(renderer.destroyed).toBe(true);
  });
});
